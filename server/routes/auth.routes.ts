import express from 'express';
import crypto from 'crypto';
import {
  findUserById,
  findUserByIdentifier,
  findUserByPhoneNumber,
  createUser,
  updateUser,
  ensureDefaultAdminAndUsers
} from '../db/index.js';
import {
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
  requestCodeSchema,
  verifyCodeSchema,
  forgotPasswordRequestOtpSchema,
  resetPasswordWithOtpSchema,
  loginSchema,
  updateProfileSchema
} from '../utils/validation.js';
import { normalizePhoneNumber, maskPhoneNumber } from '../utils/phone.js';
import { toPublicUser } from '../utils/publicUser.js';
import { clearAuthCookie } from '../utils/authCookie.js';
import { isAdminAccount, isOwnerPhone, renewDeviceSession, startSession } from '../utils/session.js';
import {
  createOtpChallenge,
  verifyOtpChallenge,
  consumeOtpChallenge,
  OTP_COOLDOWN_SECONDS,
  OTP_EXPIRATION_SECONDS,
  type CreateOtpChallengeResult,
} from '../otp/index.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { MAX_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';

type RefusedChallenge = Extract<CreateOtpChallengeResult, { success: false }>;

function refuseChallenge(res: express.Response, refused: RefusedChallenge) {
  const wait = refused.code === 'COOLDOWN_ACTIVE' || refused.code === 'SMS_DAILY_LIMIT';
  return res.status(wait ? 429 : 400).json({
    code: refused.code,
    messageFa: refused.messageFa,
    ...(wait ? { retryAfterSeconds: refused.retryAfterSeconds } : {})
  });
}

/**
 * A text message alone never opens an admin account or sets its password (ADR-051 §4): a number
 * can be hijacked, and in staging the code is shown on screen to anyone who types the number.
 */
function refuseAdminByCode(res: express.Response) {
  return res.status(403).json({
    code: 'ADMIN_PASSWORD_REQUIRED',
    messageFa: 'این حساب فقط با رمز باز می‌شود؛ «ورود با رمز» را بزن.'
  });
}

/** Never an admin, never with a pass (ADR-040). Two verifies at once end in one account. */
async function createPlainAccount(phoneNumber: string) {
  try {
    return await createUser({ phoneNumber, name: `کاربر ${phoneNumber.slice(-4)}`, isAdmin: false });
  } catch (error: any) {
    const existing = await findUserByPhoneNumber(phoneNumber);
    if (existing && (error?.code === 'P2002' || /already exists/i.test(String(error?.message)))) return existing;
    throw error;
  }
}

export function registerAuthRoutes(app: express.Express): void {
  /* =========================================================================
   * AUTHENTICATION ENDPOINTS (Phone-First Architecture)
   * ========================================================================= */

  // 1. One door (ADR-051): the same request for a new and a known number, and the same answer.
  app.post('/api/auth/code/request', validateBody(requestCodeSchema), async (req, res, next) => {
    try {
      const phoneNumber: string = req.body.phoneNumber;
      const challenge = await createOtpChallenge({ phoneNumber, purpose: 'SIGN_IN' });
      if (!challenge.success) return refuseChallenge(res, challenge);
      res.json({
        success: true,
        phoneNumber: maskPhoneNumber(phoneNumber),
        messageFa: 'کد ورود فرستاده شد.',
        expiresInSeconds: challenge.expiresInSeconds,
        cooldownSeconds: challenge.cooldownSeconds,
        ...(challenge.debugCode ? { debugCode: challenge.debugCode } : {})
      });
    } catch (error) {
      next(error);
    }
  });

  // 2. The code opens the number's account, or makes a plain one if there is none.
  app.post('/api/auth/code/verify', validateBody(verifyCodeSchema), async (req, res, next) => {
    try {
      const { phoneNumber, code } = req.body as { phoneNumber: string; code: string };
      const verified = await verifyOtpChallenge({ phoneNumber, code, purpose: 'SIGN_IN', consume: false });
      if (!verified.success) {
        return res.status(400).json({
          code: verified.code,
          messageFa: verified.messageFa,
          remainingAttempts: verified.remainingAttempts
        });
      }

      const known = await findUserByPhoneNumber(phoneNumber);
      if (known ? isAdminAccount(known) : isOwnerPhone(phoneNumber)) {
        await consumeOtpChallenge(verified.challengeId);
        return refuseAdminByCode(res);
      }

      const user = known ?? (await createPlainAccount(phoneNumber));
      // Last, so a failed write above leaves the code usable for another try.
      await consumeOtpChallenge(verified.challengeId);

      const token = startSession(res, user);
      res.json({ success: true, isNewAccount: !known, token, user: toPublicUser(user) });
    } catch (error) {
      next(error);
    }
  });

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
            isAdmin: true
          });
        } else {
          masterAdmin.isAdmin = true;
        }

        const token = startSession(res, masterAdmin);
        return res.json({
          success: true,
          message: 'ورود مدیر تأیید شد.',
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

      const token = startSession(res, user);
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
        expiresInSeconds: OTP_EXPIRATION_SECONDS,
        cooldownSeconds: OTP_COOLDOWN_SECONDS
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

      if (!challengeRes.success) return refuseChallenge(res, challengeRes);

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

      if (isAdminAccount(user)) {
        if (verifyRes.challengeId) await consumeOtpChallenge(verifyRes.challengeId);
        return refuseAdminByCode(res);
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
      const token = startSession(res, updated || { ...user, tokenVersion: nextTokenVersion });
      res.json({
        success: true,
        messageFa: 'رمز تازه ثبت شد؛ دستگاه‌های دیگر از حساب خارج شدند.',
        token,
        user: toPublicUser(updated || user)
      });
    } catch (error) {
      next(error);
    }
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

      let user: Awaited<ReturnType<typeof findUserById>> = null;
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

      const token = startSession(res, user);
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

  // A lost phone or a borrowed computer: every other session of this account ends now.
  app.post('/api/auth/logout-others', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      if (req.user!.isImpersonated) {
        return res.status(403).json({ code: 'FORBIDDEN', messageFa: 'این کار در حالت شبیه‌سازی مجاز نیست.' });
      }
      const user = await findUserById(req.user!.userId);
      if (!user) return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      const tokenVersion = (user.tokenVersion ?? 0) + 1;
      const updated = await updateUser(user.id, { tokenVersion });
      const token = startSession(res, { ...(updated || user), tokenVersion });
      res.json({ success: true, token });
    } catch (error) {
      next(error);
    }
  });

  // Get profile (+ feature flags for client pivot gates)
  const handleMe = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const user = await findUserById(req.user!.userId);
      if (!user) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      }
      const isMaster = isSuperAdminIdentifier(user.phoneNumber) || isSuperAdminIdentifier(user.email);
      if (!req.user!.isImpersonated) renewDeviceSession(req, res, user);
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
