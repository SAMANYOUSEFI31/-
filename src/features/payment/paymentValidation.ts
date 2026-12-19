import { UserProfile, UserSubscriptionTier } from '../../../shared/types';

export const RECOGNIZED_TIERS: readonly UserSubscriptionTier[] = ['free', 'bootcamp', 'vip_samurai'];

function isFutureIso(value: unknown): value is string {
  return typeof value === 'string' && !isNaN(Date.parse(value)) && Date.parse(value) > Date.now();
}

export interface AuthoritativePaymentValidationParams {
  data: any;
  currentUserId: string;
  expectedAuthority: string;
}

export interface AuthoritativePaymentReceipt {
  refId: string;
  cardPan?: string;
  date: string;
  amount: number;
}

export interface AuthoritativePaymentValidationResult {
  valid: boolean;
  errorCode?: string;
  errorMessageFa?: string;
  validatedUser?: UserProfile;
  receipt?: AuthoritativePaymentReceipt;
}

/**
 * Validates that the payment verification response contains a valid, authoritative server user and subscription result.
 * Plan-aware: a guide-only plan grants `bootcampExpiresAt` and leaves `isVip` false; a VIP plan grants
 * `isVip` + VIP dates. Every entitlement field comes from the server response, never from the client
 * (no invented tier, no hardcoded isVip, no invented dates, no fallback refId).
 */
export function validateAuthoritativePaymentResponse(
  params: AuthoritativePaymentValidationParams,
  currentUserProfile: UserProfile
): AuthoritativePaymentValidationResult {
  const { data, currentUserId, expectedAuthority } = params;

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      errorCode: 'INVALID_RESPONSE_FORMAT',
      errorMessageFa: 'پاسخ دریافتی از سرور نامعتبر است.'
    };
  }

  // 1. Status check: 100 (newly completed) or 101 (idempotent duplicate success)
  if (data.status !== 100 && data.status !== 101) {
    return {
      valid: false,
      errorCode: data.code || 'PAYMENT_NOT_CONFIRMED',
      errorMessageFa: data.messageFa || 'تراکنش توسط درگاه پرداخت تایید نشد.'
    };
  }

  const serverUser = data.user;
  const serverSub = data.subscription;

  // 2. Server user must be present
  if (!serverUser || typeof serverUser !== 'object') {
    return {
      valid: false,
      errorCode: 'MISSING_SERVER_USER',
      errorMessageFa: 'اطلاعات کاربر در پاسخ تایید تراکنش موجود نیست.'
    };
  }

  // 3. user.id must match authenticated current userProfile.id
  if (!serverUser.id || serverUser.id !== currentUserId) {
    return {
      valid: false,
      errorCode: 'USER_ID_MISMATCH',
      errorMessageFa: 'شناسه کاربر با اطلاعات حساب جاری مطابقت ندارد.'
    };
  }

  // 4. user.tier must be a recognized application tier
  if (!RECOGNIZED_TIERS.includes(serverUser.tier)) {
    return {
      valid: false,
      errorCode: 'INVALID_USER_TIER',
      errorMessageFa: 'سطح کاربری ارتقا یافته توسط سرور ناشناخته است.'
    };
  }

  // 5. The server must have granted something: VIP (with its dates) or the guide (bootcampExpiresAt).
  const grantsVip = serverUser.isVip === true;
  const grantsGuide = isFutureIso(serverUser.bootcampExpiresAt);
  if (!grantsVip && !grantsGuide) {
    return {
      valid: false,
      errorCode: 'NO_ENTITLEMENT_GRANTED',
      errorMessageFa: 'سرور دسترسی تازه‌ای برای این پرداخت ثبت نکرده است.'
    };
  }

  if (grantsVip) {
    // 6. VIP grants need a valid vipSince
    if (
      !serverUser.vipSince ||
      typeof serverUser.vipSince !== 'string' ||
      serverUser.vipSince.trim() === '' ||
      isNaN(Date.parse(serverUser.vipSince))
    ) {
      return {
        valid: false,
        errorCode: 'INVALID_VIP_SINCE',
        errorMessageFa: 'تاریخ شروع اشتراک توسط سرور ارسال نشده یا نامعتبر است.'
      };
    }

    // 7. VIP grants need a valid future vipExpiresAt
    if (
      !serverUser.vipExpiresAt ||
      typeof serverUser.vipExpiresAt !== 'string' ||
      isNaN(Date.parse(serverUser.vipExpiresAt))
    ) {
      return {
        valid: false,
        errorCode: 'INVALID_VIP_EXPIRES_AT',
        errorMessageFa: 'تاریخ انقضای اشتراک نامعتبر است.'
      };
    }
    if (Date.parse(serverUser.vipExpiresAt) <= Date.now()) {
      return {
        valid: false,
        errorCode: 'EXPIRED_VIP_DATE',
        errorMessageFa: 'تاریخ انقضای اشتراک در آینده قرار ندارد.'
      };
    }
  }

  // 8. user.paymentRefId must be a non-empty string
  if (
    !serverUser.paymentRefId ||
    typeof serverUser.paymentRefId !== 'string' ||
    serverUser.paymentRefId.trim() === ''
  ) {
    return {
      valid: false,
      errorCode: 'MISSING_PAYMENT_REF_ID',
      errorMessageFa: 'کد پیگیری پرداخت در اطلاعات کاربر ثبت نشده است.'
    };
  }

  // 9. subscription presence and status must be SUCCESS
  if (!serverSub || typeof serverSub !== 'object' || serverSub.status !== 'SUCCESS') {
    return {
      valid: false,
      errorCode: 'SUBSCRIPTION_NOT_SUCCESS',
      errorMessageFa: 'وضعیت ثبت اشتراک در سرور تایید نشده است.'
    };
  }

  // 10. subscription userId must match authenticated user
  if (serverSub.userId !== currentUserId) {
    return {
      valid: false,
      errorCode: 'SUBSCRIPTION_USER_MISMATCH',
      errorMessageFa: 'شناسه مالک اشتراک با کاربر جاری مطابقت ندارد.'
    };
  }

  // 11. subscription authority must match active requested authority
  if (!serverSub.authority || serverSub.authority !== expectedAuthority) {
    return {
      valid: false,
      errorCode: 'AUTHORITY_MISMATCH',
      errorMessageFa: 'شناسه تراکنش با درخواست فعال تطابق ندارد.'
    };
  }

  // 12. subscription refId must match confirmed result
  const confirmedRefId = data.refId || serverUser.paymentRefId;
  if (!serverSub.refId || serverSub.refId !== confirmedRefId) {
    return {
      valid: false,
      errorCode: 'REF_ID_MISMATCH',
      errorMessageFa: 'کد پیگیری اشتراک با رسید پرداخت مطابقت ندارد.'
    };
  }

  // 13. amount must be a positive integer
  const amount = serverSub.amount ?? data.amount;
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) {
    return {
      valid: false,
      errorCode: 'INVALID_AMOUNT',
      errorMessageFa: 'مبلغ تراکنش نامعتبر است.'
    };
  }

  // The receipt shows when the server completed this payment, not when VIP first started.
  const paidAt = [serverSub.updatedAt, serverSub.createdAt].find(
    (v) => typeof v === 'string' && !isNaN(Date.parse(v))
  );
  if (!paidAt) {
    return {
      valid: false,
      errorCode: 'MISSING_PAYMENT_DATE',
      errorMessageFa: 'زمان ثبت تراکنش در پاسخ سرور نیست.'
    };
  }

  // Construct validated UserProfile without invented values:
  // Strictly preserve user's own activeCycleLimit, do NOT inject activeCycleLimit: 99
  const validatedUser: UserProfile = {
    ...currentUserProfile,
    id: serverUser.id,
    name: typeof serverUser.name === 'string' ? serverUser.name : currentUserProfile.name,
    email: typeof serverUser.email === 'string' ? serverUser.email : currentUserProfile.email,
    phoneNumber: typeof serverUser.phoneNumber === 'string' ? serverUser.phoneNumber : currentUserProfile.phoneNumber,
    isVip: grantsVip,
    tier: serverUser.tier as UserSubscriptionTier,
    vipSince: grantsVip ? serverUser.vipSince : undefined,
    vipExpiresAt: grantsVip ? serverUser.vipExpiresAt : undefined,
    bootcampExpiresAt: typeof serverUser.bootcampExpiresAt === 'string' ? serverUser.bootcampExpiresAt : undefined,
    paymentRefId: serverUser.paymentRefId,
    // Active cycle limit is preserved from authoritative server or existing profile, NEVER 99
    activeCycleLimit: typeof serverUser.activeCycleLimit === 'number'
      ? serverUser.activeCycleLimit
      : currentUserProfile.activeCycleLimit
  };

  const receipt: AuthoritativePaymentReceipt = {
    refId: confirmedRefId,
    cardPan: serverSub.cardPan || data.cardPan || undefined,
    date: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(paidAt)),
    amount
  };

  return {
    valid: true,
    validatedUser,
    receipt
  };
}
