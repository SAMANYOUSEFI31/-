import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import crypto from 'crypto';
import {
  initializeDatabase,
  closeDatabase,
  findUserById,
  findUserByIdentifier,
  findUserByPhoneNumber,
  createUser,
  updateUser,
  deleteUser,
  getUserCycles,
  getCycleById,
  createCycle,
  updateCycle,
  archiveCycle,
  restoreCycle,
  deleteCycle,
  getUserDailyLogs,
  getDailyLogById,
  upsertDailyLog,
  updateDailyLog,
  deleteDailyLog,
  ConcurrencyConflictError,
  PreconditionRequiredError,
  createSubscriptionRecord,
  completeSubscription,
  markSubscriptionFailed,
  findSubscriptionByAuthority,
  getUserSubscriptions,
  adminGetAllUsers,
  adminUpdateUser,
  adminCreateTestUser,
  adminGetAllSubscriptions,
  adminGetOverviewStats,
  ensureDefaultAdminAndUsers,
  isPrismaAvailable,
  isDatabaseReady,
  getPlanById,
  isValidPlanId,
  getAllPlans
} from './server/db/index.js';
import { getPaymentAdapter } from './server/payment/index.js';
import {
  generateToken,
  verifyToken,
  authMiddleware,
  adminMiddleware,
  superAdminMiddleware,
  optionalAuthMiddleware,
  AuthenticatedRequest
} from './server/auth.js';
import { logImpersonationAudit } from './server/audit.js';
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
  isProduction,
  isQuickLoginEnabled,
  isOtpDebugEnabled,
  isMockOtpEnabled,
  isMockPaymentEnabled,
  getSecurityCapabilities
} from './server/security.js';
import {
  apiRateLimiter,
  authRateLimiter,
  setSecurityHeaders,
  requestIdMiddleware,
  getRequestId,
  errorHandler
} from './server/middleware/security.js';
import {
  validateBody,
  registerSchema,
  registerRequestOtpSchema,
  registerVerifyOtpSchema,
  forgotPasswordRequestOtpSchema,
  resetPasswordWithOtpSchema,
  loginSchema,
  otpRequestSchema,
  resetPasswordSchema,
  createCycleSchema,
  updateCycleSchema,
  upsertDailyLogSchema,
  updateDailyLogSchema,
  autopsySchema,
  updateProfileSchema,
  paymentRequestSchema,
  paymentVerifySchema
} from './server/utils/validation.js';
import { normalizePhoneNumber, isValidIranianMobile } from './server/utils/phone.js';
import { createOtpChallenge, verifyOtpChallenge, consumeOtpChallenge } from './server/otp/index.js';

dotenv.config();

const app = express();
const PORT = 3000;

// Trust proxy required for Cloud Run / reverse proxies and IP-based rate limiting
app.set('trust proxy', 1);

// Request ID Middleware (Generates server-authoritative X-Request-ID for every request)
app.use(requestIdMiddleware);

// Vercel Serverless Gateway & Route Path Normalization
// Preserves full /api/... path structure if serverless gateway passes forwarded URI
app.use((req, res, next) => {
  try {
    const forwardedUri = (req.headers['x-forwarded-uri'] as string) || (req.headers['x-matched-path'] as string);
    if (forwardedUri && forwardedUri.startsWith('/api')) {
      req.url = forwardedUri;
    } else if (req.query && (req.query.path || req.query['path[]'])) {
      const rawPath = req.query.path || req.query['path[]'];
      const pathSegments = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath);
      if (pathSegments && !req.url.startsWith(`/api/${pathSegments}`)) {
        const queryIndex = req.url.indexOf('?');
        const search = queryIndex >= 0 ? req.url.slice(queryIndex) : '';
        req.url = `/api/${pathSegments}${search}`;
      }
    }
  } catch (e) {
    // Fail-safe pass-through
  }
  next();
});

// Apply Security Headers (CSP, HSTS, No-Sniff, etc.)
app.use(setSecurityHeaders);

// JSON Body Parser
app.use(express.json());

// Lazy Database Initialization
let isDbInitialized = false;
let dbInitPromise: Promise<void> | null = null;
let lastDbInitAttempt = 0;
const DB_INIT_RETRY_COOLDOWN_MS = 5000;

app.use(async (req, res, next) => {
  // Static assets and front-end bundles do not block on DB connectivity
  if (!req.path.startsWith('/api')) {
    return next();
  }

  if (!isDbInitialized) {
    const now = Date.now();
    if (!dbInitPromise && now - lastDbInitAttempt >= DB_INIT_RETRY_COOLDOWN_MS) {
      lastDbInitAttempt = now;
      dbInitPromise = initializeDatabase()
        .then(() => {
          isDbInitialized = true;
        })
        .catch((err) => {
          console.error('[Database Init Error]:', err?.message || err);
          if (isProduction()) {
            isDbInitialized = false;
            // Cooldown before allowing next re-init attempt to prevent request-flood thread starvation
            setTimeout(() => {
              dbInitPromise = null;
            }, DB_INIT_RETRY_COOLDOWN_MS);
          } else {
            isDbInitialized = true; // Non-production environments allow fallback
          }
        });
    }
    if (dbInitPromise) {
      await dbInitPromise;
    }
  }
  next();
});

/* =========================================================================
 * RATE LIMITING LAYER (Brute-Force & Anti-Spam Protection)
 * ========================================================================= */

// General API Limiter applied to all /api routes
app.use('/api', apiRateLimiter);

// Strict Authentication Limiter applied to auth routes
app.use('/api/auth', authRateLimiter);

// Root API endpoint (prevents "Cannot GET /api" when root /api is requested)
app.get(['/api', '/api/'], (req, res) => {
  const ready = isDatabaseReady();
  res.status(200).json({
    status: 'ok',
    service: 'Bushido Discipline OS API',
    ready,
    health: '/api/health',
    timestamp: new Date().toISOString()
  });
});

// Minimal public health check endpoint (Container & PaaS Liveness/Health Probe - never exposes sensitive diagnostics)
app.get('/api/health', (req, res) => {
  const ready = isDatabaseReady();
  const isProd = isProduction();
  const statusCode = ready ? 200 : (isProd ? 503 : 200);

  res.status(statusCode).json({
    status: ready ? 'ok' : 'degraded',
    ready,
    timestamp: new Date().toISOString()
  });
});

// Public readiness probe - truthfully reports database persistence availability without diagnostic leakage
const handleReadiness = (req: express.Request, res: express.Response) => {
  const ready = isDatabaseReady();
  if (ready) {
    return res.status(200).json({
      status: 'ready',
      ready: true,
      timestamp: new Date().toISOString()
    });
  }
  return res.status(503).json({
    status: 'unavailable',
    ready: false,
    code: 'SERVICE_UNAVAILABLE',
    messageFa: 'سرویس پایگاه داده در دسترس نیست.',
    timestamp: new Date().toISOString()
  });
};

app.get('/api/ready', handleReadiness);
app.get('/api/readiness', handleReadiness);
app.get('/api/health/ready', handleReadiness);

// Detailed system diagnostics for administrators (Strictly protected by adminMiddleware)
app.get('/api/admin/diagnostics', adminMiddleware, (req: AuthenticatedRequest, res) => {
  const memory = process.memoryUsage();
  res.json({
    status: 'ok',
    engine: 'Bushido Discipline OS',
    capabilities: getSecurityCapabilities(),
    nodeVersion: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    memoryRssMb: Math.round(memory.rss / 1024 / 1024),
    database: {
      driver: isPrismaAvailable ? 'postgresql_prisma' : 'local_file_fallback',
      isPrismaAvailable: Boolean(isPrismaAvailable),
      isReady: isDatabaseReady(),
      isServerlessVercel: Boolean(process.env.VERCEL)
    }
  });
});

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

    const payload: Record<string, any> = {
      success: true,
      phoneNumber: canonicalPhone,
      messageFa: `کد تایید ۵ رقمی برای شماره ${canonicalPhone} ارسال شد.`,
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

    if (!isProduction()) {
      console.log(`[Bushido Auth] User registered successfully with phone: ${canonicalPhone}`);
    }

    res.json({
      success: true,
      message: 'ثبت‌نام شما در مرام‌نامه بوشیدو با موفقیت انجام شد.',
      token,
      user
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

      return res.json({
        success: true,
        message: 'فرمانده ارشد سامورایی، ورود به سامانه تایید شد.',
        token,
        user: masterAdmin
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

    res.json({ success: true, token, user });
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

    const user = await findUserByPhoneNumber(canonicalPhone);
    if (!user) {
      return res.status(404).json({
        code: 'USER_NOT_FOUND',
        messageFa: 'حساب کاربری با این شماره موبایل یافت نشد.'
      });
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
      phoneNumber: canonicalPhone,
      messageFa: `کد تایید ۵ رقمی بازیابی رمز عبور برای ${canonicalPhone} ارسال شد.`,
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
      purpose: 'PASSWORD_RESET'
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

    res.json({
      success: true,
      messageFa: 'رمز عبور با موفقیت به‌روزرسانی شد و تمام نشست‌های قبلی باطل گردیدند.',
      token,
      user: updated || user
    });
  } catch (error) {
    next(error);
  }
});

// 6. Send OTP (Restricted Purpose-Specific Adapter - No generic auto-auth)
app.post('/api/auth/send-otp', async (req, res, next) => {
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
    if (purpose === 'PHONE_REGISTRATION' && existing) {
      return res.status(400).json({
        code: 'USER_EXISTS',
        messageFa: 'حساب کاربری با این شماره موبایل قبلاً ثبت شده است. لطفاً وارد شوید.'
      });
    }
    if (purpose === 'PASSWORD_RESET' && !existing) {
      return res.status(404).json({
        code: 'USER_NOT_FOUND',
        messageFa: 'حساب کاربری با این شماره موبایل یافت نشد.'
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
      phoneNumber: canonicalPhone,
      purpose,
      messageFa: `کد تایید ۵ رقمی برای شماره ${canonicalPhone} ارسال شد.`,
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
      isAdmin: Boolean(user.isAdmin)
    });

    res.json({ success: true, token, user });
  } catch (error) {
    next(error);
  }
});

// Get profile
app.get('/api/auth/me', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await findUserById(req.user!.userId);
    if (!user) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
    }
    const isMaster = isSuperAdminIdentifier(user.phoneNumber) || isSuperAdminIdentifier(user.email);
    const sanitizedUser = {
      ...user,
      isAdmin: Boolean(user.isAdmin) || isMaster
    };
    res.json({ user: sanitizedUser });
  } catch (error) {
    next(error);
  }
});

// Update profile (Phase 3A.3 Profile Allow-List & Privilege Boundary Integrity)
const handleProfileUpdate = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const { name, nightOwlCutoffHour, accentTheme } = req.body;
    
    const updatePayload: Record<string, any> = {};
    if (typeof name === 'string' && name.trim()) {
      updatePayload.name = name.trim().slice(0, 80);
    }
    if (typeof nightOwlCutoffHour === 'number' && Number.isInteger(nightOwlCutoffHour) && nightOwlCutoffHour >= 0 && nightOwlCutoffHour <= 23) {
      updatePayload.nightOwlCutoffHour = nightOwlCutoffHour;
    }
    if (typeof accentTheme === 'string' && ['amber', 'emerald', 'crimson', 'cyan'].includes(accentTheme)) {
      updatePayload.accentTheme = accentTheme;
    }

    const updated = await updateUser(userId, updatePayload);
    res.json({ user: updated });
  } catch (error) {
    next(error);
  }
};

app.put('/api/auth/profile', authMiddleware, validateBody(updateProfileSchema), handleProfileUpdate);
app.put('/api/user/profile', authMiddleware, validateBody(updateProfileSchema), handleProfileUpdate);

/* =========================================================================
 * CYCLES ENDPOINTS
 * ========================================================================= */

app.get('/api/cycles', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const cycles = await getUserCycles(userId);
    res.json({ cycles });
  } catch (error) {
    next(error);
  }
});

app.get('/api/cycles/:id', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const cycleId = req.params.id;
    const cycle = await getCycleById(userId, cycleId);
    if (!cycle) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'چرخه مورد نظر یافت نشد.' });
    }
    res.json({ cycle });
  } catch (error) {
    next(error);
  }
});

app.post('/api/cycles', authMiddleware, validateBody(createCycleSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const targetId = req.body.id || (req.body.clientOperationId ? `cyc_${userId}_${req.body.clientOperationId}` : undefined);
    if (targetId) {
      const existing = await getCycleById(userId, targetId);
      if (existing) {
        return res.status(200).json({ cycle: existing, deduplicated: true });
      }
    }
    const newCycle = await createCycle(userId, req.body);
    res.json({ cycle: newCycle });
  } catch (error: any) {
    if (error?.code === 'CYCLE_ID_COLLISION') {
      return res.status(409).json({
        code: 'CYCLE_ID_COLLISION',
        messageFa: 'شناسه چرخه قبلاً توسط کاربر دیگری ثبت شده است.'
      });
    }
    next(error);
  }
});

function parseExpectedRevision(req: express.Request): number | undefined {
  if (typeof req.body?.expectedRevision === 'number' && Number.isInteger(req.body.expectedRevision) && req.body.expectedRevision > 0) {
    return req.body.expectedRevision;
  }
  if (typeof req.body?.revision === 'number' && Number.isInteger(req.body.revision) && req.body.revision > 0) {
    return req.body.revision;
  }
  const queryRev = req.query.expectedRevision ?? req.query.revision;
  if (typeof queryRev === 'string' && /^\d+$/.test(queryRev)) {
    const num = parseInt(queryRev, 10);
    if (num > 0) return num;
  }
  const ifMatch = req.headers['if-match'];
  if (typeof ifMatch === 'string') {
    const cleanMatch = ifMatch.replace(/^"|"$/g, '').trim();
    if (/^\d+$/.test(cleanMatch)) {
      const num = parseInt(cleanMatch, 10);
      if (num > 0) return num;
    }
  }
  const xExpectedRevision = req.headers['x-expected-revision'];
  if (typeof xExpectedRevision === 'string' && /^\d+$/.test(xExpectedRevision)) {
    const num = parseInt(xExpectedRevision, 10);
    if (num > 0) return num;
  }
  return undefined;
}

app.put('/api/cycles/:id', authMiddleware, validateBody(updateCycleSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const cycleId = req.params.id;
    const expectedRevision = parseExpectedRevision(req);
    const updated = await updateCycle(userId, cycleId, req.body, expectedRevision);

    if (!updated) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'چرخه مورد نظر یافت نشد.' });
    }
    res.json({ cycle: updated });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: 'این چرخه در دستگاه دیگری به‌روزرسانی شده است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    next(error);
  }
});

app.put('/api/cycles/:id/archive', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const cycleId = req.params.id;
    const expectedRevision = parseExpectedRevision(req);
    const updated = await archiveCycle(userId, cycleId, expectedRevision);
    if (!updated) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'چرخه مورد نظر یافت نشد.' });
    }
    res.json({ cycle: updated, success: true });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: 'این چرخه در دستگاه دیگری به‌روزرسانی شده است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    next(error);
  }
});

app.put('/api/cycles/:id/restore', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const cycleId = req.params.id;
    const expectedRevision = parseExpectedRevision(req);
    const updated = await restoreCycle(userId, cycleId, expectedRevision);
    if (!updated) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'چرخه مورد نظر یافت نشد.' });
    }
    res.json({ cycle: updated, success: true });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: 'این چرخه در دستگاه دیگری به‌روزرسانی شده است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    next(error);
  }
});

app.delete('/api/cycles/:id', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const cycleId = req.params.id;
    const expectedRevision = parseExpectedRevision(req);
    const success = await deleteCycle(userId, cycleId, expectedRevision);

    if (!success) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'چرخه مورد نظر برای حذف یافت نشد.' });
    }
    res.json({ success: true, messageFa: 'چرخه و گزارش‌های مرتبط حذف شدند.' });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: 'این چرخه در دستگاه دیگری تغییر یافته است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    next(error);
  }
});

/* =========================================================================
 * DAILY LOGS ENDPOINTS
 * ========================================================================= */

const handleUpsertDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const expectedRevision = parseExpectedRevision(req);
    const log = await upsertDailyLog(userId, req.body, expectedRevision);
    res.json({ log, success: true });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: error.messageFa || error.message || 'این گزارش روزانه در دستگاه دیگری به‌روزرسانی شده است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    if (error?.code === 'CYCLE_NOT_FOUND' || error?.message?.includes('Cycle not found')) {
      return res.status(404).json({
        code: 'CYCLE_NOT_FOUND',
        messageFa: 'چرخه مشخص شده یافت نشد یا متعلق به کاربر دیگری است.'
      });
    }
    next(error);
  }
};

const handleGetDailyLogs = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const cycleId = typeof req.query.cycleId === 'string' ? req.query.cycleId.slice(0, 100) : undefined;
    const logs = await getUserDailyLogs(userId, cycleId);
    res.json({ logs, success: true });
  } catch (error) {
    next(error);
  }
};

const handleGetSingleDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const logId = req.params.id;
    const log = await getDailyLogById(userId, logId);
    if (!log) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'گزارش روزانه یافت نشد.' });
    }
    res.json({ log, success: true });
  } catch (error) {
    next(error);
  }
};

const handleUpdateDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const logId = req.params.id;
    const expectedRevision = parseExpectedRevision(req);
    const updated = await updateDailyLog(userId, logId, req.body, expectedRevision);
    if (!updated) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'گزارش روزانه مورد نظر یافت نشد.' });
    }
    res.json({ log: updated, success: true });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: 'این گزارش روزانه در دستگاه دیگری به‌روزرسانی شده است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    if (error?.code === 'CYCLE_NOT_FOUND' || error?.message?.includes('Cycle not found')) {
      return res.status(404).json({
        code: 'CYCLE_NOT_FOUND',
        messageFa: 'چرخه مشخص شده یافت نشد یا متعلق به کاربر دیگری است.'
      });
    }
    next(error);
  }
};

const handleDeleteDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const logId = req.params.id;
    const expectedRevision = parseExpectedRevision(req);
    const success = await deleteDailyLog(userId, logId, expectedRevision);
    if (!success) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'گزارش روزانه برای حذف یافت نشد.' });
    }
    res.json({ success: true, messageFa: 'گزارش روزانه با موفقیت حذف شد.' });
  } catch (error: any) {
    if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
      return res.status(428).json({
        code: 'PRECONDITION_REQUIRED',
        messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
        entityType: error.entityType,
        entityId: error.entityId
      });
    }
    if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
      return res.status(409).json({
        code: 'CONFLICT',
        messageFa: 'این گزارش روزانه در دستگاه دیگری تغییر یافته است.',
        entityType: error.entityType,
        entityId: error.entityId,
        currentRevision: error.currentRevision,
        expectedRevision: error.expectedRevision
      });
    }
    next(error);
  }
};

app.get('/api/logs', authMiddleware, handleGetDailyLogs);
app.get('/api/logs/:id', authMiddleware, handleGetSingleDailyLog);
app.post('/api/logs', authMiddleware, validateBody(upsertDailyLogSchema), handleUpsertDailyLog);
app.post('/api/logs/upsert', authMiddleware, validateBody(upsertDailyLogSchema), handleUpsertDailyLog);
app.put('/api/logs/:id', authMiddleware, validateBody(updateDailyLogSchema), handleUpdateDailyLog);
app.delete('/api/logs/:id', authMiddleware, handleDeleteDailyLog);

app.get('/api/daily-logs', authMiddleware, handleGetDailyLogs);
app.get('/api/daily-logs/:id', authMiddleware, handleGetSingleDailyLog);
app.post('/api/daily-logs', authMiddleware, validateBody(upsertDailyLogSchema), handleUpsertDailyLog);
app.put('/api/daily-logs/:id', authMiddleware, validateBody(updateDailyLogSchema), handleUpdateDailyLog);
app.delete('/api/daily-logs/:id', authMiddleware, handleDeleteDailyLog);

/* =========================================================================
 * DETERMINISTIC REASONING ENGINE
 * ========================================================================= */

app.post('/api/ai/autopsy', authMiddleware, validateBody(autopsySchema), (req: AuthenticatedRequest, res, next) => {
  try {
    const { missedHabits, failureReason, failureTime, userNotes } = req.body;
    
    if (failureReason === 'دلایل شخصی') {
      return res.json({
        analysis: 'شرایط بیرونی یا رویداد غیرمنتظره مسیر روز را قطع کرده است.',
        psychologicalTrap: 'تله سرزنش بیهوده',
        countermeasure: 'قانون مقابله: بازگشت پرقدرت به ریتم اصلی از فردا صبح.',
        tacticalActionTomorrow: 'اجرای بدون درنگ اولین فونداسیون روز در ثانیه اول بیداری.'
      });
    }

    let trap = 'تله توهم کنترل زمان';
    let analysis = 'عدم مرزبندی مشخص میان ساعات تمرکز باعث فرسایش اراده شده است.';
    let countermeasure = 'قانون مقابله: مسدودسازی کلیه عوامل حواس‌پرتی.';
    let tacticalActionTomorrow = 'تعیین دقیق سنگین‌ترین وظیفه فردا روی کاغذ.';

    if (failureTime === 'اول روز') {
      trap = 'تله اینرسی صبحگاهی';
      countermeasure = 'قانون ۳۰ دقیقه اول: ورود مستقیم به روتین فونداسیون.';
    } else if (failureTime === 'وسط روز') {
      trap = 'تله افت دوپامین پس از ظهر';
      countermeasure = 'قانون بلوک عمیق ۹۰ دقیقه‌ای.';
    } else if (failureTime === 'آخر روز') {
      trap = 'تله تخلیه مخزن اراده';
      countermeasure = 'قانون خط قرمز ساعت ۲۱: هیچ عادتی نباید پس از ۹ شب بماند.';
    }

    if (missedHabits && missedHabits.length > 0) {
      analysis += ` عدم اجرای «${missedHabits.join('، ')}» مستقیماً ساختار روز را تضعیف کرده است.`;
    }

    res.json({ analysis, psychologicalTrap: trap, countermeasure, tacticalActionTomorrow });
  } catch (error) {
    next(error);
  }
});

// Deterministic Sensei Coach
app.post('/api/ai/coach', authMiddleware, (req, res, next) => {
  try {
    const { disciplinePercentage } = req.body;
    const pct = typeof disciplinePercentage === 'number' ? disciplinePercentage : 75;
    let coachVerdict = '';

    if (pct >= 80) {
      coachVerdict = 'دلاور، شاخص انضباط نشان‌دهنده شکل‌گیری دیسیپلین پولادین است.';
    } else if (pct >= 60) {
      coachVerdict = 'عملکرد شما در وضعیت انضباط پایدار ارزیابی می‌شود.';
    } else {
      coachVerdict = 'هشدار دیوان بوشیدو: اختلال در ساختار تعهدات مشاهده می‌شود.';
    }

    res.json({
      coachVerdict,
      keyAdvice: 'روی ساعت طلایی شروع روز تمرکز کن.',
      strategicWarning: 'بدهی‌های حل‌نشده انرژی روانی را می‌بلعند.',
      bushidoQuote: 'راه سامورایی در پایبندی بی‌چون‌وچرا به عهد خویش است.'
    });
  } catch (error) {
    next(error);
  }
});

// Court Verdict
app.post('/api/ai/verdict', authMiddleware, (req, res, next) => {
  try {
    const { disciplinePercentage, cycleTitle } = req.body;
    const pct = typeof disciplinePercentage === 'number' ? disciplinePercentage : 70;
    
    let grade = 'B';
    let verdict = '';
    
    if (pct >= 85) grade = 'A+';
    else if (pct >= 70) grade = 'A';
    else if (pct >= 50) grade = 'B';
    else grade = 'C';

    verdict = `دیوان عالی بوشیدو چرخه «${cycleTitle || 'نبرد'}» را با شاخص ${pct}٪ در رتبه ${grade} تایید می‌کند.`;

    res.json({
      verdict,
      grade,
      senseiNotes: 'ساختار روزانه تثبیت شده است.',
      strengths: ['پایداری در شروع روز', 'بازیابی موثر'],
      weaknesses: ['نوسان مقطعی'],
      tacticalPlanForNextCycle: 'تثبیت روزهای استاندارد.'
    });
  } catch (error) {
    next(error);
  }
});

/* =========================================================================
 * PAYMENT & SUBSCRIPTION GATEWAY (Phase 2C Authoritative Plan Trust Boundary)
 * ========================================================================= */

// Authoritative Plans Catalog Endpoint
app.get(['/api/plans', '/api/payment/plans'], (req, res) => {
  res.json({
    success: true,
    plans: getAllPlans()
  });
});

/* =========================================================================
 * BOOTCAMP OFFER ENDPOINTS (guide10 → monthly subscription product)
 * ========================================================================= */
app.get('/api/bootcamp/program', async (_req, res, next) => {
  try {
    const { getBootcampProgram } = await import('./src/features/bootcamp/content/guide21.js');
    res.json({ success: true, program: getBootcampProgram() });
  } catch (error) {
    next(error);
  }
});

app.get('/api/bootcamp/me', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { getBootcampEntitlementForUser, listBootcampProgress } = await import('./server/bootcamp/store.js');
    const payload = await getBootcampEntitlementForUser(req.user!.userId);
    if (!payload) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
    }
    const progress = await listBootcampProgress(req.user!.userId, payload.program.id);
    res.json({
      success: true,
      entitlement: payload.entitlement,
      program: payload.program,
      progress,
      user: {
        id: payload.user.id,
        isVip: payload.user.isVip,
        vipExpiresAt: payload.user.vipExpiresAt,
        bootcampExpiresAt: payload.user.bootcampExpiresAt,
        tier: payload.user.tier,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/bootcamp/progress', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { upsertBootcampProgress, getBootcampEntitlementForUser } = await import('./server/bootcamp/store.js');
    const userId = req.user!.userId;
    const entitled = await getBootcampEntitlementForUser(userId);
    if (!entitled?.entitlement.entitled) {
      return res.status(403).json({
        code: 'BOOTCAMP_LOCKED',
        messageFa: 'برای ثبت پیشرفت بوت‌کمپ باید اشتراک ماهانه یا دسترسی سامورایی فعال باشد.',
      });
    }
    const programId = String(req.body?.programId || entitled.program.id);
    const dayIndex = Number(req.body?.dayIndex);
    if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > entitled.program.durationDays) {
      return res.status(400).json({ code: 'INVALID_DAY', messageFa: 'شماره روز بوت‌کمپ نامعتبر است.' });
    }
    const row = await upsertBootcampProgress({
      userId,
      programId,
      dayIndex,
      completed: req.body?.completed !== false,
      note: typeof req.body?.note === 'string' ? req.body.note.slice(0, 2000) : null,
      revision: Number(req.body?.revision) || 1,
      lastClientOperationId: typeof req.body?.lastClientOperationId === 'string' ? req.body.lastClientOperationId : null,
    });
    res.json({ success: true, progress: row });
  } catch (error) {
    next(error);
  }
});

app.post('/api/payment/request', authMiddleware, validateBody(paymentRequestSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { planId, amount, description } = req.body;
    const userId = req.user!.userId;

    // 1. Authoritative Plan Validation: Server is the sole authority for plan details and pricing
    const plan = getPlanById(planId);
    if (!plan) {
      return res.status(400).json({
        code: 'INVALID_PLAN',
        messageFa: 'طرح اشتراک انتخاب شده نامعتبر است. لطفاً یکی از طرح‌های معتبر دیوان را انتخاب نمایید.'
      });
    }

    // 2. Amount Integrity: Reject any client attempts to define or manipulate the plan amount
    if (typeof amount === 'number' && amount !== plan.priceToman) {
      return res.status(400).json({
        code: 'AMOUNT_MISMATCH',
        messageFa: 'مبلغ ارسالی با قیمت مصوب طرح مطابقت ندارد.'
      });
    }

    const trustedAmount = plan.priceToman;
    const trustedDescription = description || `ارتقا به ${plan.title}`;
    
    // 3. Provider-Neutral Gateway Resolution (Phase 5A Core)
    const adapter = getPaymentAdapter();
    if (!adapter) {
      return res.status(503).json({
        code: 'PAYMENT_UNAVAILABLE',
        messageFa: 'درگاه پرداخت در حال حاضر در دسترس نیست.'
      });
    }

    let requestResult;
    try {
      requestResult = await adapter.requestPayment({
        userId,
        planId: plan.id,
        amount: trustedAmount,
        description: trustedDescription
      });
    } catch (error) {
      const normalized = adapter.normalizeProviderError(error);
      return res.status(normalized.retryable ? 503 : 400).json({
        code: normalized.code,
        messageFa: normalized.messageFa,
        retryable: normalized.retryable
      });
    }

    await createSubscriptionRecord({
      userId,
      planId: plan.id,
      amount: trustedAmount,
      authority: requestResult.authority,
      description: trustedDescription
    });

    res.json({
      status: 100,
      authority: requestResult.authority,
      paymentUrl: requestResult.paymentUrl,
      amount: trustedAmount,
      planId: plan.id,
      mode: requestResult.mode,
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/payment/verify', authMiddleware, validateBody(paymentVerifySchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { authority } = req.body;
    const userId = req.user!.userId;

    const existingSub = await findSubscriptionByAuthority(authority);

    if (!existingSub) {
      return res.status(404).json({
        code: 'NOT_FOUND',
        messageFa: 'رکورد تراکنش یافت نشد.'
      });
    }

    // Ownership boundary enforcement: User can only verify their own subscription
    if (existingSub.userId !== userId) {
      return res.status(403).json({
        code: 'FORBIDDEN',
        messageFa: 'شما دسترسی به تایید یا مشاهده تراکنش کاربر دیگری را ندارید.'
      });
    }
    
    // Idempotency check: SUCCESS is terminal; return confirmed result without re-processing
    if (existingSub.status === 'SUCCESS') {
      const user = await findUserById(userId);
      return res.json({
        status: 101,
        refId: existingSub.refId,
        cardPan: existingSub.cardPan,
        authority: existingSub.authority,
        amount: existingSub.amount,
        messageFa: 'این تراکنش قبلاً با موفقیت ثبت و تایید شده است.',
        tier: user?.tier || 'vip_samurai',
        subscription: existingSub,
        user: user || undefined
      });
    }

    // Terminal status check: FAILED transactions cannot be re-verified
    if (existingSub.status === 'FAILED') {
      return res.status(400).json({
        code: 'TRANSACTION_ALREADY_FAILED',
        messageFa: 'این تراکنش قبلاً با وضعیت ناموفق ثبت شده است و امکان تایید مجدد ندارد.',
        subscription: existingSub
      });
    }

    // 4. Provider-Neutral Gateway Resolution (Phase 5A Core)
    const adapter = getPaymentAdapter();
    if (!adapter) {
      return res.status(503).json({
        code: 'PAYMENT_UNAVAILABLE',
        messageFa: 'امکان تایید تراکنش در این محیط وجود ندارد.'
      });
    }

    let verifyResult;
    try {
      verifyResult = await adapter.verifyPayment({
        authority,
        expectedAmount: existingSub.amount
      });
    } catch (error) {
      const normalized = adapter.normalizeProviderError(error);
      // Thrown exception (timeout, transport drop, generic error) during verify:
      // Subscription MUST REMAIN PENDING! Do NOT mark failed. Do NOT activate VIP.
      const statusCode = normalized.retryable ? 503 : 400;
      return res.status(statusCode).json({
        code: normalized.code,
        messageFa: normalized.messageFa,
        retryable: normalized.retryable
      });
    }

    if (!verifyResult || !verifyResult.success || verifyResult.status === 'FAILED') {
      const isRetryable = Boolean(
        verifyResult?.retryable ||
        verifyResult?.failureClassification === 'RETRYABLE_ERROR' ||
        verifyResult?.failureClassification === 'AMBIGUOUS_RESULT'
      );
      const isDefinitive = !isRetryable && (
        verifyResult?.failureClassification === 'DEFINITIVE_REJECTION' ||
        verifyResult?.retryable === false
      );

      if (isDefinitive) {
        // Only a definitive normalized non-retryable rejection may call markSubscriptionFailed
        await markSubscriptionFailed(authority, verifyResult?.errorMessageFa || 'تراکنش توسط درگاه تایید نشد.');
        return res.status(400).json({
          code: verifyResult?.errorCode || 'PAYMENT_FAILED',
          messageFa: verifyResult?.errorMessageFa || 'تراکنش توسط درگاه تایید نشد.',
          retryable: false
        });
      } else {
        // Retryable timeout, transport failure, temporary unavailability, or ambiguous result:
        // Subscription MUST REMAIN PENDING! Do NOT mark failed. Do NOT activate VIP.
        return res.status(503).json({
          code: verifyResult?.errorCode || 'PAYMENT_TEMPORARY_ERROR',
          messageFa: verifyResult?.errorMessageFa || 'پاسخ قطعی از درگاه دریافت نشد. وضعیت تراکنش در انتظار تایید باقی ماند.',
          retryable: true
        });
      }
    }

    // Provider claimed success (verifyResult.success === true && verifyResult.status === 'SUCCESS')
    // Validate Provider-confirmed refId evidence (Task 1)
    const confirmedRefId = typeof verifyResult.refId === 'string' ? verifyResult.refId.trim() : '';
    if (!confirmedRefId) {
      return res.status(503).json({
        code: 'INVALID_PROVIDER_SUCCESS_RESPONSE',
        messageFa: 'پاسخ تایید درگاه فاقد شناسه پیگیری معتبر است. وضعیت تراکنش در انتظار بررسی باقی ماند.',
        retryable: true,
        failureClassification: 'AMBIGUOUS_RESULT'
      });
    }

    // cardPan may be absent if provider does not supply it; do not invent fake cardPan
    const confirmedCardPan = typeof verifyResult.cardPan === 'string' && verifyResult.cardPan.trim()
      ? verifyResult.cardPan.trim()
      : null;

    // 5. Atomic Completion & Entitlement Activation
    const completed = await completeSubscription(
      authority,
      confirmedRefId,
      confirmedCardPan,
      { expectedUserId: userId }
    );

    if (!completed) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'رکورد تراکنش یافت نشد.' });
    }

    res.json({
      status: 100,
      refId: completed.refId,
      cardPan: completed.cardPan,
      authority: completed.authority,
      amount: completed.amount,
      messageFa: 'تراکنش با موفقیت تایید شد و حساب شما ارتقا یافت.',
      tier: completed.user?.tier || 'vip_samurai',
      subscription: completed,
      user: completed.user
    });
  } catch (error) {
    next(error);
  }
});

const handleGetUserSubscriptions = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  try {
    const userId = req.user!.userId;
    const subscriptions = await getUserSubscriptions(userId);
    res.json({ subscriptions, success: true });
  } catch (error) {
    next(error);
  }
};

app.get('/api/user/subscriptions', authMiddleware, handleGetUserSubscriptions);
app.get('/api/subscriptions/my', authMiddleware, handleGetUserSubscriptions);

/* =========================================================================
 * ADMIN PANEL ENDPOINTS & STRICT RBAC CONTROLS (Phase 3)
 * ========================================================================= */

function checkIsSuperAdminUser(user?: { email?: string | null; phoneNumber?: string | null } | null): boolean {
  if (!user) return false;
  if (user.phoneNumber && (isSuperAdminIdentifier(user.phoneNumber) || (SUPER_ADMIN_PHONE && user.phoneNumber === SUPER_ADMIN_PHONE))) return true;
  if (user.email && (isSuperAdminIdentifier(user.email) || (SUPER_ADMIN_EMAIL && user.email === SUPER_ADMIN_EMAIL))) return true;
  return false;
}

app.get('/api/admin/stats', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const callerUser = await findUserById(req.user!.userId);
    const isCallerSuperAdmin = checkIsSuperAdminUser(callerUser);
    const stats = await adminGetOverviewStats();
    res.json({ 
      stats,
      isCallerSuperAdmin
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/users', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const callerUser = await findUserById(req.user!.userId);
    const isCallerSuperAdmin = checkIsSuperAdminUser(callerUser);
    const rawUsers = await adminGetAllUsers();

    const users = rawUsers.map(u => ({
      ...u,
      isSuperAdmin: checkIsSuperAdminUser(u)
    }));

    res.json({ 
      users,
      isCallerSuperAdmin
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/role', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const callerUser = await findUserById(req.user!.userId);
    const isCallerSuperAdmin = checkIsSuperAdminUser(callerUser);
    res.json({
      role: isCallerSuperAdmin ? 'super_admin' : 'admin',
      isSuperAdmin: isCallerSuperAdmin,
      isAdmin: true,
      userId: req.user!.userId
    });
  } catch (error) {
    next(error);
  }
});

app.put('/api/admin/users/:id', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.params.id;
    const { tier, isVip, isAdmin, name, daysExtension } = req.body;

    const callerUser = await findUserById(req.user!.userId);
    const isCallerSuperAdmin = checkIsSuperAdminUser(callerUser);

    const targetUser = await findUserById(userId);
    if (!targetUser) {
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر مورد نظر یافت نشد.' });
    }

    const isTargetSuperAdmin = checkIsSuperAdminUser(targetUser);

    // Rule 1: Super Admin Immutability Shield
    if (isTargetSuperAdmin) {
      if (isAdmin === false || isVip === false || tier === 'free') {
        return res.status(403).json({ 
          code: 'FORBIDDEN_SUPER_ADMIN_IMMUTABLE', 
          messageFa: 'حساب مالک و فرمانده کل سامانه (Super Admin) دارای مصونیت کامل بوده و غیرقابل تنزل یا لغو دسترسی است.' 
        });
      }
      if (!isCallerSuperAdmin) {
        return res.status(403).json({
          code: 'FORBIDDEN',
          messageFa: 'ویرایش اطلاعات حساب سوپر ادمین برای سایر مدیران اکیداً ممنوع است.'
        });
      }
    }

    // Rule 2: Admin Protection Shield (Non-Super Admins CANNOT modify other Admins)
    if (Boolean(targetUser.isAdmin) && !isTargetSuperAdmin) {
      if (!isCallerSuperAdmin) {
        return res.status(403).json({
          code: 'FORBIDDEN_ADMIN_MUTATION',
          messageFa: 'مدیران عادی مجاز به ویرایش، تنزل، تمدید یا عزل سایر مدیران سامانه نیستند. این اختیارات منحصراً در صلاحیت سوپر ادمین است.'
        });
      }
    }

    // Rule 3: Strict RBAC for Admin Role Changes (Only Super Admin can grant/revoke admin rights)
    if (typeof isAdmin === 'boolean' && isAdmin !== Boolean(targetUser.isAdmin)) {
      if (!isCallerSuperAdmin) {
        return res.status(403).json({
          code: 'SUPER_ADMIN_REQUIRED',
          messageFa: 'تغییر سطح دسترسی مدیران و ارتقا یا تنزل نقش ادمین منحصراً در صلاحیت سوپر ادمین (فرمانده کل سامانه) می‌باشد.'
        });
      }
    }

    const updated = await adminUpdateUser(userId, {
      tier,
      isVip: typeof isVip === 'boolean' ? isVip : (tier ? tier === 'vip_samurai' : undefined),
      isAdmin: typeof isAdmin === 'boolean' ? isAdmin : undefined,
      name,
      daysExtension: Number(daysExtension) || undefined
    });

    res.json({ 
      user: {
        ...updated,
        isSuperAdmin: checkIsSuperAdminUser(updated)
      }, 
      messageFa: 'اطلاعات کاربر با موفقیت به‌روزرسانی شد.' 
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/users/create-test', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { name, email, phoneNumber, tier, isVip, isAdmin } = req.body;

    const callerUser = await findUserById(req.user!.userId);
    const isCallerSuperAdmin = checkIsSuperAdminUser(callerUser);

    // Rule 3: Only Super Admin can create admin test accounts
    if (isAdmin && !isCallerSuperAdmin) {
      return res.status(403).json({
        code: 'SUPER_ADMIN_REQUIRED',
        messageFa: 'تعیین نقش مدیر برای کاربران جدید فقط در صلاحیت سوپر ادمین می‌باشد.'
      });
    }

    const user = await adminCreateTestUser({
      name: name?.trim() || 'کاربر آزمایشی بوشیدو',
      email: email?.trim() || undefined,
      phoneNumber: phoneNumber?.trim() || undefined,
      tier: tier || (isVip ? 'vip_samurai' : 'free'),
      isVip: Boolean(isVip || tier === 'vip_samurai'),
      isAdmin: Boolean(isAdmin && isCallerSuperAdmin)
    });

    const token = generateToken({
      userId: user.id,
      email: user.email,
      phoneNumber: user.phoneNumber,
      isVip: user.isVip,
      tier: user.tier,
      isAdmin: Boolean(user.isAdmin)
    });

    res.json({ 
      success: true, 
      user: {
        ...user,
        isSuperAdmin: checkIsSuperAdminUser(user)
      }, 
      token, 
      messageFa: `حساب جدید «${user.name}» ایجاد گردید.` 
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/admin/impersonate', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId || typeof targetUserId !== 'string' || !targetUserId.trim()) {
      return res.status(400).json({ code: 'INVALID_REQUEST', messageFa: 'شناسه کاربر هدف الزامی است.' });
    }

    const cleanTargetId = targetUserId.trim();
    if (cleanTargetId === req.user!.userId) {
      logImpersonationAudit({
        eventType: 'impersonation_denied',
        impersonatorAdminId: req.user!.userId,
        targetUserId: cleanTargetId,
        result: 'failure',
        errorCode: 'SELF_IMPERSONATION_FORBIDDEN'
      });
      return res.status(400).json({ code: 'SELF_IMPERSONATION_FORBIDDEN', messageFa: 'شبیه‌سازی حساب خود مجاز نمی‌باشد.' });
    }

    const targetUser = await findUserById(cleanTargetId);
    if (!targetUser) {
      logImpersonationAudit({
        eventType: 'impersonation_target_not_found',
        impersonatorAdminId: req.user!.userId,
        targetUserId: cleanTargetId,
        result: 'failure',
        errorCode: 'NOT_FOUND'
      });
      return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر مورد نظر یافت نشد.' });
    }

    const isTargetMaster = isSuperAdminIdentifier(targetUser.phoneNumber) || isSuperAdminIdentifier(targetUser.email);
    if (Boolean(targetUser.isAdmin) || isTargetMaster) {
      logImpersonationAudit({
        eventType: 'impersonation_denied',
        impersonatorAdminId: req.user!.userId,
        targetUserId: targetUser.id,
        result: 'failure',
        errorCode: 'ADMIN_TARGET_IMPERSONATION_FORBIDDEN'
      });
      return res.status(403).json({
        code: 'ADMIN_TARGET_IMPERSONATION_FORBIDDEN',
        messageFa: 'شبیه‌سازی حساب مدیر دیگر مجاز نمی‌باشد.'
      });
    }

    // Scoped impersonation token: isAdmin is ALWAYS false for impersonated sessions
    const token = generateToken({
      userId: targetUser.id,
      email: targetUser.email,
      phoneNumber: targetUser.phoneNumber,
      isVip: Boolean(targetUser.isVip),
      tier: targetUser.tier,
      isAdmin: false,
      tokenVersion: targetUser.tokenVersion ?? 0,
      isImpersonated: true,
      impersonatedBy: req.user!.userId
    });

    logImpersonationAudit({
      eventType: 'impersonation_started',
      impersonatorAdminId: req.user!.userId,
      targetUserId: targetUser.id,
      result: 'success'
    });

    res.json({
      success: true,
      token,
      user: {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        phoneNumber: targetUser.phoneNumber,
        tier: targetUser.tier,
        isVip: Boolean(targetUser.isVip),
        isAdmin: false,
        vipExpiresAt: targetUser.vipExpiresAt
      },
      messageFa: `شبیه‌سازی کاربر فعال شد.`
    });
  } catch (error) {
    next(error);
  }
});

app.post(['/api/admin/impersonate/exit', '/api/admin/exit-impersonation'], async (req: AuthenticatedRequest, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logImpersonationAudit({
        eventType: 'impersonation_exit_failed',
        impersonatorAdminId: null,
        targetUserId: null,
        result: 'failure',
        errorCode: 'UNAUTHORIZED'
      });
      return res.status(401).json({ code: 'UNAUTHORIZED', messageFa: 'توکن مدیر جهت خروج ارائه نشده است.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken<any>(token);
    if (!decoded || !decoded.userId || decoded.isImpersonated) {
      logImpersonationAudit({
        eventType: 'impersonation_exit_failed',
        impersonatorAdminId: decoded?.userId || null,
        targetUserId: null,
        result: 'failure',
        errorCode: 'INVALID_ADMIN_TOKEN'
      });
      return res.status(401).json({ code: 'INVALID_ADMIN_TOKEN', messageFa: 'توکن مدیر نامعتبر است.' });
    }

    const adminUser = await findUserById(decoded.userId);
    if (!adminUser) {
      logImpersonationAudit({
        eventType: 'impersonation_exit_failed',
        impersonatorAdminId: decoded.userId,
        targetUserId: null,
        result: 'failure',
        errorCode: 'ADMIN_NOT_FOUND'
      });
      return res.status(401).json({ code: 'ADMIN_NOT_FOUND', messageFa: 'حساب مدیر یافت نشد.' });
    }

    const userVersion = adminUser.tokenVersion ?? 0;
    const tokenVersion = decoded.tokenVersion ?? 0;
    if (tokenVersion < userVersion) {
      logImpersonationAudit({
        eventType: 'impersonation_exit_failed',
        impersonatorAdminId: adminUser.id,
        targetUserId: null,
        result: 'failure',
        errorCode: 'SESSION_REVOKED'
      });
      return res.status(401).json({ code: 'SESSION_REVOKED', messageFa: 'نشست مدیر منقضی شده است.' });
    }

    const isMaster = isSuperAdminIdentifier(adminUser.phoneNumber) || isSuperAdminIdentifier(adminUser.email);
    if (!adminUser.isAdmin && !isMaster) {
      logImpersonationAudit({
        eventType: 'impersonation_exit_failed',
        impersonatorAdminId: adminUser.id,
        targetUserId: null,
        result: 'failure',
        errorCode: 'NOT_AN_ADMIN'
      });
      return res.status(403).json({ code: 'NOT_AN_ADMIN', messageFa: 'حساب معتبر مدیریت نمی‌باشد.' });
    }

    // Note: targetUserId originates from request body and is client-reported metadata (non-authoritative).
    // The server does not treat this as server-authoritative session state because impersonation context
    // is held client-side during session simulation.
    const rawTargetUserId = req.body?.targetUserId;
    const clientReportedTargetUserId = typeof rawTargetUserId === 'string' && rawTargetUserId.trim()
      ? rawTargetUserId.trim()
      : null;

    logImpersonationAudit({
      eventType: 'impersonation_exited',
      impersonatorAdminId: adminUser.id,
      targetUserId: clientReportedTargetUserId,
      result: 'success'
    });

    res.json({
      success: true,
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        phoneNumber: adminUser.phoneNumber,
        tier: adminUser.tier,
        isVip: true,
        isAdmin: true
      },
      messageFa: 'خروج از شبیه‌سازی با موفقیت انجام شد.'
    });
  } catch (error) {
    logImpersonationAudit({
      eventType: 'impersonation_exit_failed',
      impersonatorAdminId: null,
      targetUserId: null,
      result: 'failure',
      errorCode: 'INTERNAL_ERROR'
    });
    res.status(500).json({ code: 'INTERNAL_ERROR', messageFa: 'خطای سرور در خروج از شبیه‌سازی.' });
  }
});

app.get('/api/admin/subscriptions', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
  try {
    const subscriptions = await adminGetAllSubscriptions();
    res.json({ subscriptions });
  } catch (error) {
    next(error);
  }
});

// Fallback JSON 404 handler for unmatched /api routes (guarantees structured JSON instead of HTML/text)
app.all('/api/*', (req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    messageFa: 'مسیر API مورد نظر یافت نشد.',
    path: req.originalUrl || req.url,
    timestamp: new Date().toISOString()
  });
});

/* =========================================================================
 * SERVER BOOT & STATIC SERVING
 * ========================================================================= */

// حل مشکل پیدا نکردن index.html در محیط ورسل
const distPath = process.env.VERCEL 
  ? path.join(process.cwd()) // در ورسل محتوای پوشه dist در همان مسیر اصلی قرار می‌گیرد
  : path.join(process.cwd(), 'dist'); // در سیستم شخصی و سایر محیط‌ها

async function startServer() {
  await initializeDatabase();

  if (!isProduction() && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        } else if (filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'), (err) => {
        if (err) {
          console.error('[Static] index.html missing or unreadable:', err.message);
          res.status(404).send('UI build not found (dist/index.html). Check Vercel build logs for vite build.');
        }
      });
    });
  }

  // خطاهای API
  app.use(errorHandler);

  if (!process.env.VERCEL) {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[Server] Bushido Discipline OS on port ${PORT}`);
    });

    const shutdown = async (signal: string) => {
      console.log(`[Server] ${signal} — shutting down...`);
      server.close(async () => {
        await closeDatabase();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }
}

if (process.env.VERCEL) {
  initializeDatabase().catch(console.error);
  app.use(express.static(distPath, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (filePath.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(distPath, 'index.html'));
  });
  app.use(errorHandler);
} else if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID && !process.env.NODE_TEST_CONTEXT && !process.execArgv.includes('--test') && !process.argv.includes('--test')) {
  startServer();
}

export { app };
export default app;
