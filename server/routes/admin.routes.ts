import express from 'express';
import {
  findUserById,
  adminListUsers,
  adminUpdateUser,
  adminCreateTestUser,
  adminListSubscriptions,
  adminGetGrowth,
  adminGetOverviewStats,
  adminGetDisciplineKpis,
} from '../db/index.js';
import type { DisciplineKpiRange } from '../db/analyticsKpis.js';
import {
  generateToken,
  verifyToken,
  adminMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import { logImpersonationAudit } from '../audit.js';
import {
  SUPER_ADMIN_PHONE,
  SUPER_ADMIN_EMAIL,
  isSuperAdminIdentifier,
  allowTestShortcuts
} from '../config/security.js';
import { toPublicUser, toPublicUsers, publicPassFields } from '../utils/publicUser.js';
import { clearAuthCookie, extractAuthToken, setAuthCookie } from '../utils/authCookie.js';
import { validateBody, adminUpdateUserSchema, MAX_GRANT_PASS_MONTHS } from '../utils/validation.js';
/**
 * Admin telemetry, RBAC mutations, and impersonation controls.
 */
export function registerAdminRoutes(app: express.Express): void {
  /* =========================================================================
   * ADMIN PANEL ENDPOINTS & STRICT RBAC CONTROLS (Phase 3)
   * ========================================================================= */

  function checkIsSuperAdminUser(user?: { email?: string | null; phoneNumber?: string | null } | null): boolean {
    if (!user) return false;
    if (user.phoneNumber && (isSuperAdminIdentifier(user.phoneNumber) || (SUPER_ADMIN_PHONE && user.phoneNumber === SUPER_ADMIN_PHONE))) return true;
    if (user.email && (isSuperAdminIdentifier(user.email) || (SUPER_ADMIN_EMAIL && user.email === SUPER_ADMIN_EMAIL))) return true;
    return false;
  }

  /** ?limit=&offset= ; bounds live in server/db/adminLists.ts. */
  function pageQuery(req: AuthenticatedRequest): { limit?: number; offset?: number } {
    const num = (v: unknown) => (typeof v === 'string' && v.trim() ? Number(v) : undefined);
    return { limit: num(req.query.limit), offset: num(req.query.offset) };
  }

  function rangeQuery(req: AuthenticatedRequest): DisciplineKpiRange {
    const allowed: DisciplineKpiRange[] = ['7d', '30d', '90d', '1y', 'all'];
    return allowed.find((r) => r === req.query.range) ?? '30d';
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
      const { items, total } = await adminListUsers({
        ...pageQuery(req),
        search: typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : undefined,
        pass: req.query.pass === 'pass' || req.query.pass === 'none' ? req.query.pass : 'all',
      });

      const users = toPublicUsers(items, (u) => ({
        isSuperAdmin: checkIsSuperAdminUser(u)
      }));

      res.json({ 
        users,
        total,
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

  app.put('/api/admin/users/:id', adminMiddleware, validateBody(adminUpdateUserSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.params.id;
      const { isAdmin, name, grantPassMonths, revokePass } = req.body;

      const callerUser = await findUserById(req.user!.userId);
      const isCallerSuperAdmin = checkIsSuperAdminUser(callerUser);

      const targetUser = await findUserById(userId);
      if (!targetUser) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر مورد نظر یافت نشد.' });
      }

      const isTargetSuperAdmin = checkIsSuperAdminUser(targetUser);

      // Rule 1: Super Admin Immutability Shield
      if (isTargetSuperAdmin) {
        if (isAdmin === false) {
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
        // Admin accounts open with a password only (ADR-051 §4), so one without it would be locked out.
        if (isAdmin && !targetUser.passwordHash) {
          return res.status(400).json({
            code: 'ADMIN_NEEDS_PASSWORD',
            messageFa: 'این کاربر هنوز رمز ندارد. اول خودش در «حساب» رمز بگذارد، بعد مدیر شود.'
          });
        }
      }

      const updated = await adminUpdateUser(userId, {
        isAdmin: typeof isAdmin === 'boolean' ? isAdmin : undefined,
        name,
        grantPassMonths: typeof grantPassMonths === 'number' ? grantPassMonths : undefined,
        revokePass: revokePass === true,
      });

      res.json({ 
        user: toPublicUser(updated, {
          isSuperAdmin: checkIsSuperAdminUser(updated)
        }), 
        messageFa: 'اطلاعات کاربر با موفقیت به‌روزرسانی شد.' 
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/admin/users/create-test', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      // Production / locked environments must never mint disposable accounts + tokens
      if (!allowTestShortcuts()) {
        return res.status(403).json({
          code: 'TEST_SHORTCUTS_DISABLED',
          messageFa: 'ایجاد کاربر آزمایشی در این محیط غیرفعال است.'
        });
      }

      const { name, email, phoneNumber, isAdmin } = req.body;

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
        isAdmin: Boolean(isAdmin && isCallerSuperAdmin)
      });
      const grantMonths = Number(req.body?.grantPassMonths);
      const created = Number.isInteger(grantMonths) && grantMonths > 0 && grantMonths <= MAX_GRANT_PASS_MONTHS
        ? (await adminUpdateUser(user.id, { grantPassMonths: grantMonths })) ?? user
        : user;

      const token = generateToken({
        userId: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        isAdmin: Boolean(user.isAdmin),
        tokenVersion: user.tokenVersion ?? 0
      });

      res.json({ 
        success: true, 
        user: toPublicUser(created, {
          isSuperAdmin: checkIsSuperAdminUser(user)
        }), 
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

      // Impersonation must not leave an admin HttpOnly cookie active (Bearer-only for target). An
      // admin who came in with that cookie gets its token back for this tab, to be able to return.
      const adminSession = extractAuthToken(req);
      clearAuthCookie(res);

      res.json({
        success: true,
        token,
        ...(adminSession.source === 'cookie' ? { adminToken: adminSession.token } : {}),
        user: {
          id: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          phoneNumber: targetUser.phoneNumber,
          isAdmin: false,
          ...publicPassFields(targetUser),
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

      // Restore admin session cookie from the validated admin Bearer presented on exit.
      const adminTokenHeader = req.headers.authorization;
      if (typeof adminTokenHeader === 'string' && adminTokenHeader.startsWith('Bearer ')) {
        const adminToken = adminTokenHeader.slice('Bearer '.length).trim();
        if (adminToken) setAuthCookie(res, adminToken);
      }

      res.json({
        success: true,
        user: {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          phoneNumber: adminUser.phoneNumber,
          isAdmin: true,
          ...publicPassFields(adminUser),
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
      const persistErr = error as { code?: string; statusCode?: number };
      if (persistErr?.code === 'SERVICE_UNAVAILABLE' || persistErr?.statusCode === 503) {
        return res.status(503).json({
          code: 'SERVICE_UNAVAILABLE',
          messageFa: 'سرویس پایگاه داده در دسترس نیست. لطفاً دقایقی دیگر مجدداً تلاش نمایید.'
        });
      }
      res.status(500).json({ code: 'INTERNAL_ERROR', messageFa: 'خطای سرور در خروج از شبیه‌سازی.' });
    }
  });

  app.get('/api/admin/subscriptions', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const { items, total } = await adminListSubscriptions(pageQuery(req));
      res.json({ subscriptions: items, total });
    } catch (error) {
      next(error);
    }
  });

  /**
   * S5 discipline-loop KPIs (tables first, events second).
   * Stays inside existing analytics surface — no 4th admin tab.
   */
  app.get('/api/admin/discipline-kpis', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      res.json({ kpis: await adminGetDisciplineKpis(rangeQuery(req)) });
    } catch (error) {
      next(error);
    }
  });

  /** Growth tab numbers, aggregated on the server (the lists are paged). */
  app.get('/api/admin/growth', adminMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      res.json({ growth: await adminGetGrowth(rangeQuery(req)) });
    } catch (error) {
      next(error);
    }
  });

}
