import express from 'express';
import {
  findUserById,
  createSubscriptionRecord,
  findSubscriptionByAuthority,
  getUserSubscriptions,
  getPlanById,
  isValidPlanId,
  getAllPlans
} from '../db/index.js';
import {
  getPaymentAdapter,
  PAYMENT_CALLBACK_PATH,
  paymentCallbackUrl,
  reconcilePendingPayments,
  settlePayment
} from '../payment/index.js';
import { logPaymentFault } from '../payment/faultLog.js';
import { isCronRequest } from '../utils/cronAuth.js';
import { PAYMENT_RETURN_PATH, PAYMENT_RETURN_PARAM } from '../../shared/config/paymentReturn.js';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  validateBody,
  paymentRequestSchema,
  paymentVerifySchema
} from '../utils/validation.js';
import { toPublicUser } from '../utils/publicUser.js';
/**
 * Plans, payment gateway handshake, and user subscription listings.
 * Extension seam (cycle-journey CJ10): emit offer_* / renewal events after successful verify.
 */
export function registerPaymentRoutes(app: express.Express): void {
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


  app.post('/api/payment/request', authMiddleware, validateBody(paymentRequestSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const { planId, amount, description } = req.body;
      const userId = req.user!.userId;

      // 1. Authoritative Plan Validation: Server is the sole authority for plan details and pricing
      const plan = getPlanById(planId);
      if (!plan) {
        return res.status(400).json({
          code: 'INVALID_PLAN',
          messageFa: 'طرح اشتراک انتخاب‌شده نامعتبر است. یکی از طرح‌های موجود را انتخاب کن.'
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
          description: trustedDescription,
          callbackUrl: paymentCallbackUrl()
        });
      } catch (error) {
        const normalized = adapter.normalizeProviderError(error);
        return res.status(normalized.retryable ? 503 : 400).json({
          code: normalized.code,
          messageFa: normalized.messageFa,
          retryable: normalized.retryable
        });
      }

      try {
        await createSubscriptionRecord({
          userId,
          planId: plan.id,
          amount: trustedAmount,
          authority: requestResult.authority,
          description: trustedDescription
        });
      } catch (error) {
        // The gateway holds a transaction we have no row for. The payer never gets its address, so
        // nobody can pay it; the line explains the orphan in the gateway's panel.
        logPaymentFault('payment_record_failed', requestResult.authority, error, {
          requestId: req.requestId,
          planId: plan.id,
          amount: trustedAmount
        });
        throw error;
      }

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
          planId: existingSub.planId,
          subscription: existingSub,
          user: user ? toPublicUser(user) : undefined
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

      const settled = await settlePayment(existingSub, adapter, { expectedUserId: userId });
      if (settled.status !== 'paid') {
        const { httpStatus, status: _status, ...body } = settled;
        return res.status(httpStatus).json(body);
      }
      const { completed } = settled;

      res.json({
        status: 100,
        refId: completed.refId,
        cardPan: completed.cardPan,
        authority: completed.authority,
        amount: completed.amount,
        messageFa: 'پرداخت تأیید شد و گذرنامهٔ فصل فعال است.',
        planId: completed.planId,
        subscription: {
          ...completed,
          user: completed.user ? toPublicUser(completed.user) : completed.user
        },
        user: completed.user ? toPublicUser(completed.user) : completed.user
      });
    } catch (error) {
      next(error);
    }
  });

  /**
   * The gateway sends the payer's browser here (GET, or a form POST at some gateways). There may be
   * no session: bank apps often come back in another browser. The purchase is settled for the
   * account that started it, as the gateway confirms it, and the app then shows that account the
   * result. The response carries nothing about the purchase.
   */
  const handleGatewayReturn = async (req: express.Request, res: express.Response) => {
    let authority: string | null = null;
    try {
      const adapter = getPaymentAdapter();
      authority = adapter?.readReturnAuthority({ ...req.query, ...(req.body ?? {}) }) ?? null;
      const sub = authority ? await findSubscriptionByAuthority(authority) : null;
      if (!sub) authority = null;
      else if (adapter && sub.status === 'PENDING') await settlePayment(sub, adapter);
    } catch (error) {
      // The row is still PENDING: the app asks again on arrival, and the daily sweep after that.
      logPaymentFault('payment_return_failed', authority, error, { requestId: req.requestId });
    }
    const query = authority ? `?${PAYMENT_RETURN_PARAM}=${encodeURIComponent(authority)}` : '';
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(303, `${PAYMENT_RETURN_PATH}${query}`);
  };
  app.get(PAYMENT_CALLBACK_PATH, handleGatewayReturn);
  app.post(PAYMENT_CALLBACK_PATH, express.urlencoded({ extended: false, limit: '10kb' }), handleGatewayReturn);

  /** Daily sweep (vercel.json `crons`) for payers who paid and never came back. */
  app.get('/api/payment/reconcile', async (req, res, next) => {
    if (!isCronRequest(req)) {
      return res.status(401).json({ code: 'UNAUTHORIZED', messageFa: 'این مسیر فقط برای زمان‌بند سرور است.' });
    }
    try {
      res.json({ success: true, ...(await reconcilePendingPayments()) });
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

}
