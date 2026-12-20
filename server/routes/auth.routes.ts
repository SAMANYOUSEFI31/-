import express from 'express';
import crypto from 'crypto';
import {
  findUserById,
  findUserByIdentifier,
  findUserByPhoneNumber,
  createUser,
  updateUser,
  deleteUser,
  ensureDefaultAdminAndUsers
} from '../db/index.js';
import {
  generateToken,
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  SUPER_ADMIN_PHONE,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PASS,
  SUPER_ADMIN_NAME,
  isSuperAdminIdentifier,
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
  allowTestShortcuts,
  isQuickLoginEnabled
} from '../config/security.js';
import {
  validateBody,
  registerRequestOtpSchema,
  registerVerifyOtpSchema,
  forgotPasswordRequestOtpSchema,
  resetPasswordWithOtpSchema,
  loginSchema,
  updateProfileSchema,
  sendOtpSchema
} from '../utils/validation.js';
import { normalizePhoneNumber, maskPhoneNumber } from '../utils/phone.js';
import { toPublicUser } from '../utils/publicUser.js';
import { setAuthCookie, clearAuthCookie } from '../utils/authCookie.js';
import { createOtpChallenge, verifyOtpChallenge, consumeOtpChallenge } from '../otp/index.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { MAX_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';

export function registerAuthRoutes(app: express.Express): void {
  /* =========================================================================
   * AUTHENTICATION ENDPOINTS (Phone-First Architecture)
   * ========================================================================= */

  // 1. Phone-First Registration: Step 1 - Request OTP
  const handleRegisterRequestOtp = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const rawPhone = req.body.phoneNumber || req.body.identifier;
      const canonicalPhone = normalizePhoneNumber(rawPhone);

      if (!canonicalPhone) {
        return res.status(400).json({
          code: 'INVALID_PHONE_NUMBER',
          messageFa: 'شماره موبایل وارد شده نامعتبر است. فرمت صحیح: ۰۹۱۲۳۴۵۶۷۸۹'
        });
      }

      const existing = await findUserByPhoneNumber(canonicalPhone);
      if (existing) {
        return res.status(400).json({
          code: 'USER_EXISTS',
          messageFa: 'کاربری با این شماره موبایل قبلاً ثبت‌نام نموده است. لطفاً وارد شوید.'
        });
      }

      const challengeRes = await createOtpChallenge({
        phoneNumber: canonicalPhone,
        purpose: 'PHONE_REGISTRATION'
      });

      if (!challengeRes.success) {
        if (challengeRes.code === 'COOLDOWN_ACTIVE') {
          return res.status(429).json({
            code: challengeRes.code,
            messageFa: challengeRes.messageFa,
            retryAfterSeconds: challengeRes.retryAfterSeconds
          });
        }
        return res.status(400).json({
          code: challengeRes.code,
          messageFa: challengeRes.messageFa
        });
      }

      const maskedPhone = maskPhoneNumber(canonicalPhone);
      const payload: Record<string, any> = {
        success: true,
        phoneNumber: maskedPhone,
        messageFa: `کد تایید ۵ رقمی برای شماره ${maskedPhone} ارسال شد.`,
        expiresInSeconds: challengeRes.expiresInSeconds,
        cooldownSeconds: challengeRes.cooldownSeconds
      };

      if (challengeRes.debugCode) {
        payload.debugCode = challengeRes.debugCode;
      }

      res.json(payload);
    } catch (error) {
      next(error);
    }
  };

  app.post('/api/auth/register/request-otp', validateBody(registerRequestOtpSchema), handleRegisterRequestOtp);
  app.post('/api/auth/register/send-otp', validateBody(registerRequestOtpSchema), handleRegisterRequestOtp);

  // 2. Phone-First Registration: Step 2 - Verify OTP & Set Password
  const handleRegisterVerifyOtp = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const rawPhone = req.body.phoneNumber || req.body.identifier;
      const { code, password, name } = req.body;

      const canonicalPhone = normalizePhoneNumber(rawPhone);
      if (!canonicalPhone) {
        return res.status(400).json({
          code: 'INVALID_PHONE_NUMBER',
          messageFa: 'شماره موبایل وارد شده نامعتبر است. فرمت صحیح: ۰۹۱۲۳۴۵۶۷۸۹'
        });
      }

      // Duplicate check before consuming challenge
      const existing = await findUserByPhoneNumber(canonicalPhone);
      if (existing) {
        return res.status(400).json({
          code: 'USER_EXISTS',
          messageFa: 'کاربری با این شماره موبایل قبلاً ثبت‌نام نموده است.'
        });
      }

      // GAP 4: Verify purpose-bound OTP without consuming yet (atomic account creation)
      const verifyRes = await verifyOtpChallenge({
        phoneNumber: canonicalPhone,
        code: String(code),
        purpose: 'PHONE_REGISTRATION',
        consume: false
      });

      if (!verifyRes.success) {
        return res.status(400).json({
          code: verifyRes.code,
          messageFa: verifyRes.messageFa,
          remainingAttempts: verifyRes.remainingAttempts
        });
      }

      const hashedPassword = await hashPassword(password);

      // GAP 4: Public registration ALWAYS creates free unprivileged user:
      // isAdmin = false, isVip = false, tier = 'free'
      // Super Admin must never be created through ordinary public registration privilege logic.
      let user;
      try {
        user = await createUser({
          phoneNumber: canonicalPhone,
          email: undefined, // Public email registration is not supported
          name: name?.trim() || `کاربر ${canonicalPhone.slice(-4)}`,
          passwordHash: hashedPassword,
          tier: 'free',
          isVip: false,
          isAdmin: false
        });
      } catch (createErr: any) {
        if (createErr.message?.includes('already exists') || createErr.code === 'P2002') {
          return res.status(400).json({
            code: 'USER_EXISTS',
            messageFa: 'کاربری با این شماره موبایل قبلاً ثبت‌نام نموده است.'
          });
        }
        throw createErr;
      }

      // Account creation succeeded: NOW consume the OTP challenge
      let challengeConsumed = false;
      if (verifyRes.challengeId) {
        challengeConsumed = await consumeOtpChallenge(verifyRes.challengeId);
      }

      // Registration Completion Consistency Invariant:
      // If post-account OTP finalization fails, safely compensate by removing the unfinalized user.
      if (!challengeConsumed && verifyRes.challengeId) {
        await deleteUser(user.id);
        return res.status(500).json({
          code: 'OTP_FINALIZATION_FAILED',
          messageFa: 'خطا در نهایی‌سازی تایید شماره. لطفاً مجدداً درخواست کد فرمایید.'
        });
      }

      const token = generateToken({
        userId: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        isVip: user.isVip,
        tier: user.tier,
        isAdmin: Boolean(user.isAdmin),
        tokenVersion: user.tokenVersion ?? 0
      });

      setAuthCookie(res, token);
      res.json({
        success: true,
        message: 'ثبت‌نام شما در مرام‌نامه بوشیدو با موفقیت انجام شد.',
        token,
        user: toPublicUser(user)
      });
    } catch (error) {
      next(error);
    }
  };

  app.post('/api/auth/register/verify-otp', validateBody(registerVerifyOtpSchema), handleRegisterVerifyOtp);
  app.post('/api/auth/register', validateBody(registerVerifyOtpSchema), handleRegisterVerifyOtp);

  // 3. Login (Phone + Password for normal users, Super Admin bypass preserved)
  app.post('/api/auth/login', validateBody(loginSchema), async (req, res, next) => {
    try {
      const rawId = req.body.phoneNumber || req.body.identifier || '';
      const password = req.body.password;
      const cleanId = String(rawId).trim();

      // Development/Fallback Ensure
      if (allowTestShortcuts()) ensureDefaultAdminAndUsers();

      // Check Super Admin Hardened Shortcut
      const isMaster = isSuperAdminIdentifier(cleanId);
      let isValidMasterPass = false;
      if (SUPER_ADMIN_PASS && SUPER_ADMIN_PASS.length >= 8 && typeof password === 'string') {
        const passBuf = Buffer.from(password, 'utf8');
        const masterBuf = Buffer.from(SUPER_ADMIN_PASS, 'utf8');
        if (passBuf.length === masterBuf.length) {
          isValidMasterPass = crypto.timingSafeEqual(passBuf, masterBuf);
        }
      }

      if (isMaster && isValidMasterPass) {
        let masterAdmin = (await findUserById('admin-master-001')) || (await findUserByIdentifier(SUPER_ADMIN_PHONE)) || (await findUserByIdentifier(SUPER_ADMIN_EMAIL));
        if (!masterAdmin) {
          const hashedPassword = await hashPassword(SUPER_ADMIN_PASS);
          masterAdmin = await createUser({
            email: SUPER_ADMIN_EMAIL,
            phoneNumber: SUPER_ADMIN_PHONE,
            name: SUPER_ADMIN_NAME,
            passwordHash: hashedPassword,
            tier: 'vip_samurai',
            isVip: true,
            isAdmin: true
          });
        } else {
          masterAdmin.isAdmin = true;
          masterAdmin.isVip = true;
        }

        const token = generateToken({
          userId: masterAdmin.id,
          email: masterAdmin.email,
          phoneNumber: masterAdmin.phoneNumber,
          isVip: true,
          tier: 'vip_samurai',
          isAdmin: true,
          tokenVersion: masterAdmin.tokenVersion ?? 0
        });

        setAuthCookie(res, token);
        return res.json({
          success: true,
          message: 'فرمانده ارشد سامورایی، ورود به سامانه تایید شد.',
          token,
          user: toPublicUser(masterAdmin)
        });
      }

      // Public authentication MUST use phone number - reject email login
      if (cleanId.includes('@')) {
        return res.status(400).json({
          code: 'EMAIL_LOGIN_NOT_SUPPORTED',
          messageFa: 'ورود فقط با شماره موبایل امکان‌پذیر است. لطفاً شماره موبایل خود را وارد نمایید.'
        });
      }

      const canonicalPhone = normalizePhoneNumber(cleanId);
      if (!canonicalPhone) {
        return res.status(400).json({
          code: 'INVALID_PHONE_NUMBER',
          messageFa: 'شماره موبایل وارد شده نامعتبر است. فرمت صحیح: ۰۹۱۲۳۴۵۶۷۸۹'
        });
      }

      const user = await findUserByPhoneNumber(canonicalPhone);
      const isMatch = user && user.passwordHash
        ? verifyPassword(password, user.passwordHash)
        : (verifyPassword(password, DUMMY_PASSWORD_HASH), false);

      if (!user || !isMatch) {
        return res.status(401).json({
          code: 'INVALID_CREDENTIALS',
          messageFa: 'شماره موبایل یا رمز عبور نادرست است.'
        });
      }

      const token = generateToken({
        userId: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        isVip: user.isVip,
        tier: user.tier,
        isAdmin: Boolean(user.isAdmin),
        tokenVersion: user.tokenVersion ?? 0
      });

      setAuthCookie(res, token);
      res.json({ success: true, token, user: toPublicUser(user) });
    } catch (error) {
      next(error);
    }
  });

  // 4. Password Recovery: Step 1 - Request OTP
  app.post('/api/auth/forgot-password', validateBody(forgotPasswordRequestOtpSchema), async (req, res, next) => {
    try {
      const rawId = req.body.phoneNumber || req.body.identifier || '';
      const cleanId = String(rawId).trim();

      const canonicalPhone = normalizePhoneNumber(cleanId);
      if (!canonicalPhone) {
        return res.status(400).json({
          code: 'INVALID_PHONE_NUMBER',
          messageFa: 'شماره موبایل وارد شده نامعتبر است. فرمت صحیح: ۰۹۱۲۳۴۵۶۷۸۹'
        });
      }

      const maskedPhone = maskPhoneNumber(canonicalPhone);
      const genericResetAck = {
        success: true as const,
        phoneNumber: maskedPhone,
        messageFa: 'اگر این شماره در سیستم ثبت شده باشد، کد بازیابی ارسال شد.',
        expiresInSeconds: 300,
        cooldownSeconds: 60
      };

      const user = await findUserByPhoneNumber(canonicalPhone);
      // Anti-enumeration: unknown phones get the same success-shaped ack (no OTP created).
      if (!user) {
        return res.json(genericResetAck);
      }

      const challengeRes = await createOtpChallenge({
        phoneNumber: canonicalPhone,
        purpose: 'PASSWORD_RESET',
        userId: user.id
      });

      if (!challengeRes.success) {
        if (challengeRes.code === 'COOLDOWN_ACTIVE') {
          return res.status(429).json({
            code: challengeRes.code,
            messageFa: challengeRes.messageFa,
            retryAfterSeconds: challengeRes.retryAfterSeconds
          });
        }
        return res.status(400).json({
          code: challengeRes.code,
          messageFa: challengeRes.messageFa
        });
      }

      const payload: Record<string, any> = {
        success: true,
        phoneNumber: maskedPhone,
        messageFa: genericResetAck.messageFa,
        expiresInSeconds: challengeRes.expiresInSeconds,
        cooldownSeconds: challengeRes.cooldownSeconds
      };

      if (challengeRes.debugCode) {
        payload.debugCode = challengeRes.debugCode;
      }

      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  // 5. Password Recovery: Step 2 - Reset Password with OTP Code
  app.post('/api/auth/reset-password', validateBody(resetPasswordWithOtpSchema), async (req, res, next) => {
    try {
      const rawId = req.body.phoneNumber || req.body.identifier || '';
      const { code, newPassword } = req.body;
      const cleanId = String(rawId).trim();

      const canonicalPhone = normalizePhoneNumber(cleanId);
      if (!canonicalPhone) {
        return res.status(400).json({
          code: 'INVALID_PHONE_NUMBER',
          messageFa: 'شماره موبایل وارد شده نامعتبر است.'
        });
      }

      const verifyRes = await verifyOtpChallenge({
        phoneNumber: canonicalPhone,
        code: String(code || ''),
        purpose: 'PASSWORD_RESET',
        consume: false
      });

      if (!verifyRes.success) {
        return res.status(400).json({
          code: verifyRes.code,
          messageFa: verifyRes.messageFa,
          remainingAttempts: verifyRes.remainingAttempts
        });
      }

      const user = await findUserByPhoneNumber(canonicalPhone);
      if (!user) {
        return res.status(404).json({
          code: 'USER_NOT_FOUND',
          messageFa: 'کاربر مورد نظر یافت نشد.'
        });
      }

      const hashed = await hashPassword(newPassword);

      // GAP 6: Invalidate all existing sessions by incrementing tokenVersion
      const nextTokenVersion = (user.tokenVersion ?? 0) + 1;
      const updated = await updateUser(user.id, {
        passwordHash: hashed,
        tokenVersion: nextTokenVersion
      });

      if (verifyRes.challengeId) {
        await consumeOtpChallenge(verifyRes.challengeId);
      }

      // Issue new session token bearing the incremented tokenVersion
      const token = generateToken({
        userId: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        isVip: user.isVip,
        tier: user.tier,
        isAdmin: Boolean(user.isAdmin),
        tokenVersion: nextTokenVersion
      });

      setAuthCookie(res, token);
      res.json({
        success: true,
        messageFa: 'رمز عبور با موفقیت به‌روزرسانی شد و تمام نشست‌های قبلی باطل گردیدند.',
        token,
        user: toPublicUser(updated || user)
      });
    } catch (error) {
      next(error);
    }
  });

  // 6. Send OTP (Restricted Purpose-Specific Adapter - No generic auto-auth)
  app.post('/api/auth/send-otp', validateBody(sendOtpSchema), async (req, res, next) => {
    try {
      const rawId = req.body.phoneNumber || req.body.identifier || '';
      const purpose = req.body.purpose;

      if (purpose !== 'PHONE_REGISTRATION' && purpose !== 'PASSWORD_RESET') {
        return res.status(400).json({
          code: 'INVALID_PURPOSE',
          messageFa: 'ارسال کد تایید فقط برای مقاصد PHONE_REGISTRATION یا PASSWORD_RESET مجاز است.'
        });
      }

      const canonicalPhone = normalizePhoneNumber(rawId);
      if (!canonicalPhone) {
        return res.status(400).json({
          code: 'INVALID_PHONE_NUMBER',
          messageFa: 'شماره موبایل وارد شده نامعتبر است. فرمت صحیح: ۰۹۱۲۳۴۵۶۷۸۹'
        });
      }

      const existing = await findUserByPhoneNumber(canonicalPhone);
      const maskedPhone = maskPhoneNumber(canonicalPhone);
      if (purpose === 'PHONE_REGISTRATION' && existing) {
        return res.status(400).json({
          code: 'USER_EXISTS',
          messageFa: 'حساب کاربری با این شماره موبایل قبلاً ثبت شده است. لطفاً وارد شوید.'
        });
      }
      // Anti-enumeration for password reset: unknown phones get a success-shaped ack.
      if (purpose === 'PASSWORD_RESET' && !existing) {
        return res.json({
          success: true,
          phoneNumber: maskedPhone,
          purpose,
          messageFa: 'اگر این شماره در سیستم ثبت شده باشد، کد بازیابی ارسال شد.',
          expiresInSeconds: 300,
          cooldownSeconds: 60
        });
      }

      const challengeRes = await createOtpChallenge({
        phoneNumber: canonicalPhone,
        purpose,
        userId: existing?.id
      });

      if (!challengeRes.success) {
        if (challengeRes.code === 'COOLDOWN_ACTIVE') {
          return res.status(429).json({
            code: challengeRes.code,
            messageFa: challengeRes.messageFa,
            retryAfterSeconds: challengeRes.retryAfterSeconds
          });
        }
        return res.status(400).json({
          code: challengeRes.code,
          messageFa: challengeRes.messageFa
        });
      }

      const responsePayload: Record<string, any> = {
        success: true,
        phoneNumber: maskedPhone,
        purpose,
        messageFa:
          purpose === 'PASSWORD_RESET'
            ? 'اگر این شماره در سیستم ثبت شده باشد، کد بازیابی ارسال شد.'
            : `کد تایید ۵ رقمی برای شماره ${maskedPhone} ارسال شد.`,
        expiresInSeconds: challengeRes.expiresInSeconds,
        cooldownSeconds: challengeRes.cooldownSeconds
      };

      if (challengeRes.debugCode) {
        responsePayload.debugCode = challengeRes.debugCode;
      }

      res.json(responsePayload);
    } catch (error) {
      next(error);
    }
  });

  // 7. Verify OTP (Deprecated Generic Route - Rejected to prevent invalid challenge consumption)
  app.post('/api/auth/verify-otp', (req, res) => {
    return res.status(400).json({
      code: 'DEPRECATED_ROUTE',
      messageFa: 'این مسیر اعتبارسنجی عمومی منسوخ شده است. لطفاً از مسیر اختصاصی ثبت‌نام (/api/auth/register/verify-otp) یا بازیابی رمز عبور (/api/auth/reset-password) استفاده فرمایید.'
    });
  });

  // 7. Quick Direct Login (Locked in Production)
  app.post('/api/auth/quick-login', async (req, res, next) => {
    try {
      if (!isQuickLoginEnabled()) {
        return res.status(403).json({
          code: 'FORBIDDEN',
          messageFa: 'ورود سریع در این محیط غیرفعال است.'
        });
      }

      const { role, userId } = req.body;
      ensureDefaultAdminAndUsers();

      let user = null;
      if (userId) {
        user = await findUserById(userId);
      } else if (role === 'admin') {
        user = (await findUserById('admin-master-001')) || (await findUserByIdentifier(SUPER_ADMIN_PHONE));
      } else if (role === 'test_user') {
        user = (await findUserById('test-user-001')) || (await findUserByIdentifier('test@bushido.app'));
      }

      if (!user) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر تست یافت نشد.' });
      }

      const token = generateToken({
        userId: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        isVip: user.isVip,
        tier: user.tier,
        isAdmin: Boolean(user.isAdmin),
        tokenVersion: user.tokenVersion ?? 0
      });

      setAuthCookie(res, token);
      res.json({ success: true, token, user: toPublicUser(user) });
    } catch (error) {
      next(error);
    }
  });

  // Explicit logout — clears HttpOnly session cookie (client also clears JS-accessible token store)
  app.post('/api/auth/logout', (req, res) => {
    clearAuthCookie(res);
    res.json({
      success: true,
      messageFa: 'خروج از حساب با موفقیت انجام شد.'
    });
  });

  // Get profile (+ feature flags for client pivot gates)
  const handleMe = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const user = await findUserById(req.user!.userId);
      if (!user) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      }
      const isMaster = isSuperAdminIdentifier(user.phoneNumber) || isSuperAdminIdentifier(user.email);
      res.json({
        user: toPublicUser({
          ...user,
          analyticsOptOut: Boolean(user.analyticsOptOut),
          isAdmin: Boolean(user.isAdmin) || isMaster
        }),
        featureFlags: resolveFeatureFlags(process.env),
      });
    } catch (error) {
      next(error);
    }
  };

  app.get('/api/auth/me', authMiddleware, handleMe);
  // Plan/docs alias — same payload as /api/auth/me
  app.get('/api/me', authMiddleware, handleMe);

  // Update profile (Phase 3A.3 Profile Allow-List & Privilege Boundary Integrity)
  const handleProfileUpdate = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const userId = req.user!.userId;
      const { name, nightOwlCutoffHour, accentTheme, analyticsOptOut } = req.body;
      
      const updatePayload: Record<string, any> = {};
      if (typeof name === 'string' && name.trim()) {
        updatePayload.name = name.trim().slice(0, 80);
      }
      if (typeof nightOwlCutoffHour === 'number' && Number.isInteger(nightOwlCutoffHour) && nightOwlCutoffHour >= 0 && nightOwlCutoffHour <= MAX_NIGHT_OWL_CUTOFF_HOUR) {
        updatePayload.nightOwlCutoffHour = nightOwlCutoffHour;
      }
      if (typeof accentTheme === 'string' && ['amber', 'emerald', 'crimson', 'cyan'].includes(accentTheme)) {
        updatePayload.accentTheme = accentTheme;
      }
      if (typeof analyticsOptOut === 'boolean') {
        updatePayload.analyticsOptOut = analyticsOptOut;
      }

      const updated = await updateUser(userId, updatePayload);
      res.json({
        user: toPublicUser(updated),
        featureFlags: resolveFeatureFlags(process.env),
      });
    } catch (error) {
      next(error);
    }
  };

  app.put('/api/auth/profile', authMiddleware, validateBody(updateProfileSchema), handleProfileUpdate);
  app.put('/api/user/profile', authMiddleware, validateBody(updateProfileSchema), handleProfileUpdate);

}
