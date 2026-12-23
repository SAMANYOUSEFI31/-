import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { getAppEnvironment, isProduction, isStaging, allowTestShortcuts, isPublicProduction } from '../config/security.js';
import { normalizePhoneNumber } from '../utils/phone.js';
import {
  clearMemoryBuckets,
  hasSharedBuckets,
  hitBucket,
  hitMemoryBucket,
  memoryBucketCount,
  type RateLimitHit,
} from '../db/rateLimit.js';

declare global {
  namespace Express {
    interface Request {
      id?: string;
      requestId?: string;
      inboundRequestId?: string;
    }
  }
}

/**
 * Request ID Middleware
 * Generates an authoritative, server-controlled unique request identifier.
 * Attaches the identifier to the request and sets the X-Request-ID response header.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.headers['x-request-id'];
  if (typeof inbound === 'string' && inbound.trim()) {
    req.inboundRequestId = inbound.trim();
  }

  const requestId = crypto.randomUUID();
  req.id = requestId;
  req.requestId = requestId;

  res.setHeader('X-Request-ID', requestId);
  next();
}

/**
 * Safe accessor for request ID
 */
export function getRequestId(req?: Request | null): string {
  if (!req) return '';
  return req.requestId || req.id || '';
}

export type RateLimitScope = 'ip' | 'compound';

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  messageFa?: string;
  /**
   * `ip` — bucket by route prefix + client IP only (blocks credential stuffing / spray).
   * `compound` — also includes body/user identifier (blocks single-account brute force).
   */
  scope?: RateLimitScope;
  /** Stable bucket namespace so mount path changes do not split counters. */
  bucket?: string;
  /**
   * Count in Postgres, shared by every serverless instance (server/db/rateLimit.ts). For the
   * limits that guard credentials or money; it costs one query per request, so the general
   * flood guard stays per instance.
   */
  shared?: boolean;
}

/** Test/ops helper: wipe all in-memory rate-limit buckets. */
export function clearRateLimitStore(): void {
  clearMemoryBuckets();
}

/** Test helper: current number of live in-memory rate-limit buckets. */
export function getRateLimitStoreSize(): number {
  return memoryBucketCount();
}

function resolveClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown-ip';
}

export function resolveClientIdentifier(req: Request): string {
  const body = req.body && typeof req.body === 'object' ? req.body : null;
  if (body) {
    const fromBody =
      body.phoneNumber || body.identifier || body.username || body.phone || body.email;
    if (fromBody !== undefined && fromBody !== null && String(fromBody).trim()) {
      const raw = String(fromBody).trim();
      return normalizePhoneNumber(raw) ?? raw.toLowerCase();
    }
  }
  const user = (req as Request & { user?: { userId?: string; id?: string } }).user;
  if (user?.userId) return String(user.userId);
  if (user?.id) return String(user.id);
  return '';
}

function buildRateLimitKey(
  req: Request,
  options: { scope: RateLimitScope; bucket: string }
): string {
  const ip = resolveClientIp(req);
  if (options.scope === 'ip') {
    return `${options.bucket}:ip:${ip}`;
  }
  const identifier = resolveClientIdentifier(req);
  return `${options.bucket}:compound:${ip}:${identifier}`;
}

/**
 * Smart Rate Limiter Middleware
 * Tracks request counts by IP and optionally by user identifier.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    max,
    messageFa = 'تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی صبر کنید.',
    scope = 'compound',
    bucket = 'api',
    shared = false
  } = options;

  const answer = (hit: RateLimitHit, now: number, res: Response, next: NextFunction): void => {
    if (hit.count > max) {
      const retryAfterSeconds = Math.ceil((hit.resetTime - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(retryAfterSeconds, 1)));
      res.status(429).json({
        code: 'RATE_LIMIT_EXCEEDED',
        messageFa,
        message: 'Too many requests, please try again later.',
      });
      return;
    }
    next();
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = buildRateLimitKey(req, { scope, bucket });
    const now = Date.now();
    if (shared && hasSharedBuckets()) {
      hitBucket(key, windowMs, now).then((hit) => answer(hit, now, res, next)).catch(next);
      return;
    }
    answer(hitMemoryBucket(key, windowMs, now), now, res, next);
  };
}

/** Run several rate limiters in series; stop if one already answered. */
export function composeRateLimiters(
  ...limiters: Array<(req: Request, res: Response, next: NextFunction) => void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const run = (index: number): void => {
      if (index >= limiters.length) {
        next();
        return;
      }
      limiters[index](req, res, (err?: unknown) => {
        if (err) {
          next(err as any);
          return;
        }
        if (res.headersSent || res.writableEnded) {
          return;
        }
        run(index + 1);
      });
    };
    run(0);
  };
}

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_IP_MAX = 40;
const AUTH_IDENTIFIER_MAX = 10;
const AUTH_RATE_LIMIT_MESSAGE_FA =
  'تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر دوباره تلاش کنید.';

/**
 * IP-scoped auth ceiling — stops password spraying across many phone numbers
 * from the same client IP even when the attacker rotates identifiers.
 */
export const authIpRateLimiter = createRateLimiter({
  windowMs: AUTH_WINDOW_MS,
  max: AUTH_IP_MAX,
  scope: 'ip',
  bucket: 'auth-ip',
  shared: true,
  messageFa: AUTH_RATE_LIMIT_MESSAGE_FA,
});

/**
 * Compound auth ceiling — IP + identifier, for single-account brute force.
 */
export const authIdentifierRateLimiter = createRateLimiter({
  windowMs: AUTH_WINDOW_MS,
  max: AUTH_IDENTIFIER_MAX,
  scope: 'compound',
  bucket: 'auth-id',
  shared: true,
  messageFa: AUTH_RATE_LIMIT_MESSAGE_FA,
});

/**
 * Strict dual Rate Limiter for Authentication routes (/api/auth)
 * Item A8: Prevents Brute-force and credential-stuffing attacks
 */
export const authRateLimiter = composeRateLimiters(
  authIpRateLimiter,
  authIdentifierRateLimiter
);

/**
 * Sign-in by code (ADR-051 §5): many people share one carrier IP (CGNAT), and each needs two
 * requests. Guessing is held by 5 tries per code, cost by the SMS budget, so the ceiling per IP is
 * higher here; the ceiling per number is the same.
 */
export const AUTH_CODE_IP_MAX = 120;
const authCodeRateLimiter = composeRateLimiters(
  createRateLimiter({
    windowMs: AUTH_WINDOW_MS,
    max: AUTH_CODE_IP_MAX,
    scope: 'ip',
    bucket: 'auth-code-ip',
    shared: true,
    messageFa: AUTH_RATE_LIMIT_MESSAGE_FA,
  }),
  authIdentifierRateLimiter
);

/**
 * Credential attempts only (ADR-030 §1). Session reads (GET /api/auth/me) and logouts are
 * not guesses: counting them made a few reloads on one network lock everyone out of /me.
 */
export function isCredentialAttempt(req: Pick<Request, 'method' | 'path'>): boolean {
  if (req.method !== 'POST') return false;
  return !/\/logout(-others)?\/?$/.test(req.path || '');
}

export const credentialAttemptRateLimiter = (req: Request, res: Response, next: NextFunction): void => {
  if (!isCredentialAttempt(req)) return next();
  if (/^\/code\//.test(req.path || '')) return authCodeRateLimiter(req, res, next);
  authRateLimiter(req, res, next);
};

/**
 * General Rate Limiter for standard API endpoints (IP-scoped; no identifier spray gap).
 * One app boot is ~12 requests and many users share one carrier IP (CGNAT), so the
 * ceiling is a flood guard, not a per-user budget (ADR-030 §1).
 */
export const API_RATE_LIMIT_MAX_PER_MINUTE = 600;
export const apiRateLimiter = createRateLimiter({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: API_RATE_LIMIT_MAX_PER_MINUTE,
  scope: 'ip',
  bucket: 'api',
});

/** Exported constants for contract tests */
export const AUTH_RATE_LIMIT_POLICY = {
  windowMs: AUTH_WINDOW_MS,
  ipMax: AUTH_IP_MAX,
  identifierMax: AUTH_IDENTIFIER_MAX,
} as const;

export type SecurityHeaderProfile = 'production' | 'development';

/**
 * Build Content-Security-Policy for the given profile.
 * Production drops script unsafe-inline/unsafe-eval (boot helpers live in /boot-shell.js).
 * style-src still allows unsafe-inline for React/CSS-in-JS residual attributes.
 */
export function buildContentSecurityPolicy(profile: SecurityHeaderProfile): string {
  if (profile === 'development') {
    return [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' *",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "frame-ancestors 'self' *"
    ].join('; ');
  }

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.zarinpal.com https://zarinpal.com",
    "font-src 'self' data:",
    "connect-src 'self' https://api.zarinpal.com https://payment.zarinpal.com https://sandbox.zarinpal.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    'upgrade-insecure-requests'
  ].join('; ');
}

export const PRODUCTION_PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), gyroscope=(), magnetometer=(), payment=(self), usb=(), interest-cohort=()';

/**
 * Headers of the production profile, for every response. On Vercel the page, scripts and icons are
 * served by the CDN and never reach this server, so `vercel.json` carries the same values; the
 * contract test in tests/security/csp-headers-hardening.test.ts keeps the two equal.
 */
export function productionSecurityHeaders(): Record<string, string> {
  return {
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'Content-Security-Policy': buildContentSecurityPolicy('production'),
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': PRODUCTION_PERMISSIONS_POLICY,
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Permitted-Cross-Domain-Policies': 'none',
    'X-Content-Type-Options': 'nosniff',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  };
}

export const JSON_BODY_LIMIT = '256kb';

/**
 * Security Headers Middleware
 * Implements strict dual-environment policy:
 * - Production: Strict CSP (no script unsafe-inline), frame lock, HSTS, Permissions-Policy, COOP
 * - Development / Test Shortcuts: Permissive embed headers for AI Studio live preview iframe
 */
export function setSecurityHeaders(req: Request, res: Response, next: NextFunction): void {
  const isDevOrTest = allowTestShortcuts();
  const profile: SecurityHeaderProfile = isDevOrTest ? 'development' : 'production';
  const production = productionSecurityHeaders();

  // HTTP Strict Transport Security (HSTS) on public production and staging HTTPS surfaces
  if (isProduction() || isPublicProduction() || isStaging()) {
    res.setHeader('Strict-Transport-Security', production['Strict-Transport-Security']);
  }

  res.setHeader('Content-Security-Policy', buildContentSecurityPolicy(profile));

  if (profile === 'production') {
    res.setHeader('X-Frame-Options', production['X-Frame-Options']);
    res.setHeader('Permissions-Policy', production['Permissions-Policy']);
    res.setHeader('Cross-Origin-Opener-Policy', production['Cross-Origin-Opener-Policy']);
    res.setHeader('Cross-Origin-Resource-Policy', production['Cross-Origin-Resource-Policy']);
    res.setHeader('X-Permitted-Cross-Domain-Policies', production['X-Permitted-Cross-Domain-Policies']);
  }

  // Prevent MIME-type sniffing
  res.setHeader('X-Content-Type-Options', production['X-Content-Type-Options']);

  // Legacy XSS filter hint (defense-in-depth; CSP is authoritative)
  res.setHeader('X-XSS-Protection', production['X-XSS-Protection']);

  // Strict Referrer Policy
  res.setHeader('Referrer-Policy', production['Referrer-Policy']);

  // Strip framework signature
  res.removeHeader('X-Powered-By');

  next();
}

/**
 * Custom Error Class for Application-specific API Errors
 */
export class AppError extends Error {
  public statusCode: number;
  public code: string;
  public messageFa: string;
  public details?: any;

  constructor(statusCode: number, code: string, messageFa: string, message?: string, details?: any) {
    super(message || messageFa);
    this.statusCode = statusCode;
    this.code = code;
    this.messageFa = messageFa;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Helper to sanitize error names for structured log output
 */
function sanitizeErrorName(rawName: any): string {
  if (typeof rawName !== 'string' || !rawName.trim()) return 'Error';
  return rawName.slice(0, 100).replace(/[^\w.-]/g, '_');
}

/**
 * Helper to sanitize error messages according to environment policy
 * In production: returns a generic safe message
 * In dev/test/staging: redacts secrets, passwords, tokens, connection strings, and OTP codes
 */
const SENSITIVE_LOG_KEY =
  'password|pass|secret|token|authorization|cookie|apiKey|api_key|merchantId|otpCode|otp_code|otp';

export function sanitizeErrorMessage(rawMessage: any, env: string): string {
  if (env === 'production') {
    return 'An internal server error occurred.';
  }
  if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
    return 'An unexpected error occurred.';
  }

  let sanitized = rawMessage;

  // Redact known environment variables and secrets if present
  const secretsToRedact = [
    process.env.JWT_SECRET,
    process.env.DATABASE_URL,
    process.env.SUPER_ADMIN_PASS,
    process.env.SUPER_ADMIN_PHONE,
    process.env.SUPER_ADMIN_EMAIL,
    process.env.ZARINPAL_MERCHANT_ID,
    process.env.SMS_API_KEY,
    process.env.ADMIN_PASS,
    process.env.ADMIN_PHONE
  ].filter((s): s is string => typeof s === 'string' && s.trim().length > 2);

  for (const secret of secretsToRedact) {
    sanitized = sanitized.split(secret).join('[REDACTED]');
  }

  // Redact Database connection URLs
  sanitized = sanitized.replace(/(?:postgres(?:ql)?|mysql|mongodb|redis|sqlite):\/\/[^\s"']+/gi, '[REDACTED_DB_URL]');

  // Redact Bearer tokens and JWTs
  sanitized = sanitized.replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]');
  sanitized = sanitized.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]');

  // JSON: "token": "value" — keep the key, drop the secret
  sanitized = sanitized.replace(
    new RegExp(`"(${SENSITIVE_LOG_KEY})"\\s*:\\s*"[^"]*"`, 'gi'),
    '"$1":"[REDACTED]"'
  );

  // key=value, header: value, and query-string secrets — capture the key, not the value.
  // Leave an already-redacted Bearer marker intact.
  sanitized = sanitized.replace(
    new RegExp(`\\b(${SENSITIVE_LOG_KEY})\\b\\s*[:=]\\s*(Bearer\\b[^\\s,;&]*|[^\\s,;&]+)`, 'gi'),
    (match, key: string, value: string) => {
      if (/^Bearer$/i.test(value)) return match;
      return `${key}=[REDACTED]`;
    }
  );

  // Redact labeled OTP / PIN digits
  sanitized = sanitized.replace(/(?:otp|code|pin)\s*[:=]?\s*(\d{5,6})/gi, 'otp:[REDACTED_OTP]');

  return sanitized;
}

/**
 * Unified API Error Handler Middleware (ErrorMap)
 * Item B4 & A9: Standard error response format and Stack Trace censoring in Production/Staging
 * Emits correlated structured JSON logs for unexpected 5xx errors.
 */
export function errorHandler(err: any, req: Request, res: Response, next: NextFunction): void {
  const isProd = isProduction();
  const appEnv = getAppEnvironment();
  const isStagingEnv = isStaging();
  const suppressStack = isProd || isStagingEnv || appEnv === 'production' || appEnv === 'staging' || appEnv === 'invalid';

  // Ensure X-Request-ID response header is preserved on error responses
  if (typeof res?.setHeader === 'function') {
    const existingHeader = typeof res?.getHeader === 'function' ? res.getHeader('X-Request-ID') : undefined;
    if (!existingHeader && (req?.requestId || req?.id)) {
      res.setHeader('X-Request-ID', (req.requestId || req.id)!);
    }
  }

  if (err.name === 'PreconditionRequiredError' || err.code === 'PRECONDITION_REQUIRED') {
    res.status(err.statusCode || 428).json({
      code: 'PRECONDITION_REQUIRED',
      messageFa: err.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
      entityType: err.entityType,
      entityId: err.entityId
    });
    return;
  }

  if (err.name === 'ConcurrencyConflictError' || err.code === 'CONFLICT') {
    res.status(409).json({
      code: 'CONFLICT',
      messageFa: err.messageFa || 'این داده در دستگاه دیگری تغییر یافته است. برای حفظ یکپارچگی، عملیات متوقف شد.',
      entityType: err.entityType,
      entityId: err.entityId,
      currentRevision: err.currentRevision,
      expectedRevision: err.expectedRevision
    });
    return;
  }

  if (err.name === 'ServiceUnavailableError' || err.code === 'SERVICE_UNAVAILABLE' || err.statusCode === 503 || err.status === 503) {
    res.status(503).json({
      code: 'SERVICE_UNAVAILABLE',
      messageFa: err.messageFa || 'سرویس پایگاه داده در دسترس نیست. لطفاً دقایقی دیگر مجدداً تلاش نمایید.',
      message: suppressStack ? 'Database persistence service is currently unavailable.' : (err.message || 'Database persistence service is currently unavailable.')
    });
    return;
  }

  const statusCode = err.statusCode || err.status || 500;
  const code = err.code || (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'API_ERROR');
  const messageFa = err.messageFa || 'خطایی در پردازش درخواست روی داد.';

  const responseBody: {
    code: string;
    messageFa: string;
    message?: string;
    details?: any;
    stack?: string;
  } = {
    code,
    messageFa,
  };

  if (!suppressStack) {
    responseBody.message = err.message || 'An unexpected error occurred.';
    if (err.details !== undefined) {
      responseBody.details = err.details;
    }
    responseBody.stack = err.stack;
  } else {
    // Suppress sensitive stack traces and internal errors in production / staging
    if (statusCode < 500) {
      responseBody.message = err.message;
      if (err.details !== undefined) {
        responseBody.details = err.details;
      }
    } else {
      responseBody.message = 'An internal server error occurred.';
    }
  }

  // Structured Server-Side Error Logging for unexpected 5xx errors
  if (statusCode >= 500) {
    const rawPath = (req.baseUrl ? req.baseUrl + req.path : req.path) || (req.originalUrl ? req.originalUrl.split('?')[0] : '') || '/';
    const normalizedPath = rawPath.split('?')[0];
    const structuredLog = {
      event: 'server_error',
      requestId: req?.requestId || req?.id || (typeof res?.getHeader === 'function' ? (res.getHeader('X-Request-ID') as string) : undefined) || 'unknown',
      method: req.method || 'UNKNOWN',
      path: normalizedPath,
      statusCode,
      errorCode: code,
      environment: appEnv,
      timestamp: new Date().toISOString(),
      errorName: sanitizeErrorName(err?.name),
      message: sanitizeErrorMessage(err?.message, appEnv),
    };
    console.error(JSON.stringify(structuredLog));
  }

  res.status(statusCode).json(responseBody);
}
