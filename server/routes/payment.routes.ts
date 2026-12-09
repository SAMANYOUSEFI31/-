import express from 'express';
import {
  findUserById,
  createSubscriptionRecord,
  completeSubscription,
  markSubscriptionFailed,
  findSubscriptionByAuthority,
  getUserSubscriptions,
  getPlanById,
  isValidPlanId,
  getAllPlans
} from '../db/index.js';
import { getPaymentAdapter } from '../payment/index.js';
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
