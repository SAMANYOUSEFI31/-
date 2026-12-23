import { UserProfile } from '../../../shared/types';
import { isValidPlanId } from '../../../shared/config/plans';
import { passFieldsFromServer, resolveOfferStatus, hasUsablePass } from '../../../shared/offer/entitlement';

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
  planId?: string;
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
 * The server must have granted a usable Cycle Pass of a known plan. Every pass field comes from the
 * server response, never from the client (no invented plan, no invented dates, no fallback refId).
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

  // 4. The server granted a usable Cycle Pass of a known plan (ADR-040).
  const pass = passFieldsFromServer(serverUser);
  if (!pass.passPlanId || !isValidPlanId(pass.passPlanId)) {
    return {
      valid: false,
      errorCode: 'INVALID_PASS_PLAN',
      errorMessageFa: 'گذرنامهٔ ثبت‌شده توسط سرور ناشناخته است.'
    };
  }
  if (!pass.passExpiresAt || isNaN(Date.parse(pass.passExpiresAt))) {
    return {
      valid: false,
      errorCode: 'INVALID_PASS_EXPIRES_AT',
      errorMessageFa: 'تاریخ پایان گذرنامه نامعتبر است.'
    };
  }
  if (!hasUsablePass(resolveOfferStatus(pass))) {
    return {
      valid: false,
      errorCode: 'NO_ENTITLEMENT_GRANTED',
      errorMessageFa: 'سرور گذرنامهٔ فعالی برای این پرداخت ثبت نکرده است.'
    };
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

  // The receipt shows when the server completed this payment.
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
  const validatedUser: UserProfile = {
    ...currentUserProfile,
    id: serverUser.id,
    name: typeof serverUser.name === 'string' ? serverUser.name : currentUserProfile.name,
    email: typeof serverUser.email === 'string' ? serverUser.email : currentUserProfile.email,
    phoneNumber: typeof serverUser.phoneNumber === 'string' ? serverUser.phoneNumber : currentUserProfile.phoneNumber,
    ...pass,
    paymentRefId: serverUser.paymentRefId
  };

  const receipt: AuthoritativePaymentReceipt = {
    refId: confirmedRefId,
    cardPan: serverSub.cardPan || data.cardPan || undefined,
    date: new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(paidAt)),
    amount,
    planId: typeof serverSub.planId === 'string' ? serverSub.planId : undefined
  };

  return {
    valid: true,
    validatedUser,
    receipt
  };
}
