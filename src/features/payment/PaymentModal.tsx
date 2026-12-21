import React, { useState } from 'react';
import { Badge, Button, Card, OptionButton } from '../../design-system';
import { UserProfile, SubscriptionPlan } from '../../../shared/types';
import { PLANS, per30DaysToman } from '../../../shared/config/plans';
import { formatPersianPrice, toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { Dialog } from '../../shared/components/overlay/Dialog';
import {
  validateAuthoritativePaymentResponse,
  AuthoritativePaymentReceipt
} from './paymentValidation';
import { readSessionToken } from '../../shared/auth/sessionTokenStore';
import { 
  Crown, 
  Check, 
  Lock, 
  CreditCard, 
  CheckCircle2, 
  AlertCircle, 
  X, 
  FlaskConical
} from 'lucide-react';

interface PaymentModalProps {
  userProfile: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onUpgradeSuccess: (updatedProfile: UserProfile) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  userProfile,
  isOpen,
  onClose,
  onUpgradeSuccess
}) => {
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>(PLANS[0]);
  const [step, setStep] = useState<'plans' | 'simulator' | 'success'>('plans');
  const [isLoading, setIsLoading] = useState(false);
  const [authority, setAuthority] = useState<string>('');
  const [paymentError, setPaymentError] = useState('');
  const [receiptData, setReceiptData] = useState<AuthoritativePaymentReceipt | null>(null);

  const titleId =
    step === 'plans'
      ? 'payment-modal-title'
      : step === 'simulator'
      ? 'payment-simulator-title'
      : 'payment-success-title';
  const descriptionId =
    step === 'plans'
      ? 'payment-modal-desc'
      : step === 'simulator'
      ? 'payment-simulator-desc'
      : 'payment-success-desc';

  const handlePlanKeyDown = (e: React.KeyboardEvent, index: number) => {
    const radios = e.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = (index + 1) % PLANS.length;
      setSelectedPlan(PLANS[nextIndex]);
      radios?.[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = (index - 1 + PLANS.length) % PLANS.length;
      setSelectedPlan(PLANS[prevIndex]);
      radios?.[prevIndex]?.focus();
    }
  };

  const handleStartPayment = async () => {
    setIsLoading(true);
    setPaymentError('');
    try {
      const token = readSessionToken();
      if (!token) {
        setPaymentError('برای خرید گذرنامه، ابتدا وارد حساب شو.');
        setIsLoading(false);
        return;
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      };

      const res = await fetch('/api/payment/request', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          planId: selectedPlan.id,
          amount: selectedPlan.priceToman,
          description: `ارتقا به ${selectedPlan.title}`,
          userEmail: userProfile.email
        })
      });

      const data = await res.json();

      if (res.status === 503 || data.code === 'PAYMENT_UNAVAILABLE') {
        setPaymentError(data.messageFa || 'درگاه پرداخت در حال حاضر در دسترس نیست.');
        return;
      }

      if (data.status === 100 && data.authority) {
        setAuthority(data.authority);

        // If external gateway URL is provided (future live provider), redirect to provider
        if (data.paymentUrl && /^https?:\/\//i.test(data.paymentUrl)) {
          window.location.href = data.paymentUrl;
          return;
        }

        // Isolated development simulator
        if (data.mode === 'provider-simulator-dev') {
          setStep('simulator');
        } else {
          setPaymentError('درگاه پرداخت پیکربندی نشده است.');
        }
      } else {
        setPaymentError(data.messageFa || data.message || 'ارتباط با درگاه پرداخت برقرار نشد؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش فرمایید.');
      }
    } catch (err) {
      console.error('Payment request error:', err);
      setPaymentError('عدم دسترسی به سرور پرداخت؛ لطفاً اتصال اینترنت خود را بررسی کرده و مجدداً تلاش نمایید.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!authority) {
      setPaymentError('شناسه پرداخت یافت نشد.');
      return;
    }

    setIsLoading(true);
    setPaymentError('');

    try {
      const token = readSessionToken();
      if (!token) {
        setPaymentError('نشست کاربری نامعتبر است. لطفاً مجدداً وارد شوید.');
        setIsLoading(false);
        return;
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      };

      const res = await fetch('/api/payment/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          authority
        })
      });
      const data = await res.json();

      // Strict server-authoritative validation (Phase 5A WP1)
      const validation = validateAuthoritativePaymentResponse(
        {
          data,
          currentUserId: userProfile.id,
          expectedAuthority: authority
        },
        userProfile
      );

      if (!validation.valid || !validation.validatedUser || !validation.receipt) {
        setPaymentError(validation.errorMessageFa || 'پاسخ تایید تراکنش نامعتبر است.');
        haptics.warningAlert();
        return;
      }

      // Validated strictly against server authoritative response
      setReceiptData(validation.receipt);
      setStep('success');
      onUpgradeSuccess(validation.validatedUser);
      soundFX.playMastery();
      haptics.masterySuccess();
    } catch (err) {
      console.error('Verify error:', err);
      setPaymentError('ارتباط با سرور تایید پرداخت برقرار نشد؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش فرمایید.');
      haptics.warningAlert();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      isBusy={isLoading}
      size="xl"
      titleId={titleId}
      descriptionId={descriptionId}
      focusKey={step}
    >
        {/* STEP 1: PLANS SELECTION */}
        {step === 'plans' && (
          <div className="flex flex-col flex-1 overflow-hidden min-h-0">
            {/* Header */}
            <div className="ds-panel-header">
              <div className="flex items-center gap-3">
                <div className="ds-section-icon">
                  <Crown aria-hidden="true" />
                </div>
                <div>
                  <h2 id="payment-modal-title" className="ds-section-title">
                    گذرنامهٔ فصل
                  </h2>
                  <p id="payment-modal-desc" className="text-sm text-role-secondary leading-relaxed mt-1">
                    ثبت، مرور و سوابق همیشه رایگان است. گذرنامه پس از فصل اول، فصل و هدف تازه و درس‌های راهنما را باز می‌کند.
                  </p>
                </div>
              </div>
              <Button variant="icon"
                onClick={onClose}
                disabled={isLoading}
                title="بستن"
                aria-label="بستن"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Scrollable Body */}
            <div className="ds-panel-body flex-1 space-y-4">
              {/* Plan Cards as accessible Radio Group */}
              <div 
                role="radiogroup" 
                aria-label="انتخاب طرح اشتراک"
                className="grid gap-3"
              >
                {PLANS.map((plan, index) => {
                  const isSelected = selectedPlan.id === plan.id;
                  return (
                    <OptionButton
                      layout="tile"
                      key={plan.id}
                      role="radio"
                      tabIndex={isSelected ? 0 : -1}
                      disabled={isLoading}
                      aria-checked={isSelected}
                      onClick={() => setSelectedPlan(plan)}
                      onKeyDown={(e) => handlePlanKeyDown(e, index)}
                    >
                      <span className="grid w-full gap-3">
                        <span className="flex flex-col @md:flex-row @md:items-center justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <span className="ds-choice-indicator" aria-hidden="true">
                              {isSelected && <Check />}
                            </span>
                            <span className="font-bold text-role-primary">{plan.title}</span>
                          </span>
                          <span className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
                              <span className="text-xl font-bold font-mono text-role-primary">{plan.formattedPrice}</span>
                              <span className="text-xs text-role-secondary">تومان</span>
                            </span>
                            {plan.isPopular && <Badge>{plan.badgeFa}</Badge>}
                          </span>
                        </span>
                        <span className="text-xs text-role-secondary font-normal">
                          {toPersianDigits(plan.durationDays ?? 30)} روز؛ معادل هر ۳۰ روز {formatPersianPrice(per30DaysToman(plan))}
                        </span>
                        <span className="grid gap-1 text-sm text-role-secondary font-normal leading-relaxed">
                          {plan.features.map((feat) => (
                            <span key={feat} className="flex items-baseline gap-2">
                              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{feat}</span>
                            </span>
                          ))}
                        </span>
                      </span>
                    </OptionButton>
                  );
                })}
              </div>

              {/* Secure Payment Note */}
              <div className="text-sm text-role-secondary">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs">پرداخت امن از طریق درگاه رسمی بانکی</span>
                </div>
              </div>

              {paymentError && (
                <div 
                  role="alert" 
                  aria-live="assertive"
                  className="ds-form-error"
                >
                  <AlertCircle className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
                  <span>{paymentError}</span>
                </div>
              )}
            </div>

            {/* Pinned Action Footer */}
            <div className="ds-panel-actions">
              <Button variant="secondary" onClick={onClose} disabled={isLoading}>
                انصراف
              </Button>
              <Button variant="primary" onClick={handleStartPayment} loading={isLoading}>
                <CreditCard aria-hidden="true" />
                <span>پرداخت آنلاین {selectedPlan.formattedPrice} تومان</span>
              </Button>
              <span className="sr-only" aria-live="polite">{isLoading && 'در حال اتصال به درگاه...'}</span>
            </div>
          </div>
        )}

        {/* STEP 2: ISOLATED DEV SIMULATOR (Clearly labelled, zero realistic banking inputs) */}
        {step === 'simulator' && (
          <div className="flex flex-col flex-1 overflow-hidden min-h-0">
            {/* Simulator Header */}
            <div className="ds-panel-header">
              <div className="flex items-center gap-2">
                <div className="ds-section-icon">
                  <FlaskConical className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id="payment-simulator-title" className="ds-section-title">
                      شبیه‌ساز پرداخت (محیط توسعه)
                    </h3>
                    <Badge>DEV ONLY</Badge>
                  </div>
                  <p id="payment-simulator-desc" className="text-sm text-role-secondary mt-1 leading-relaxed">
                    تست فنی تایید تراکنش و صدور اشتراک، بدون ورود داده‌های حساس بانکی
                  </p>
                </div>
              </div>
              <Button variant="icon"
                onClick={() => setStep('plans')}
                disabled={isLoading}
                title="بازگشت به پلن‌ها"
                aria-label="بازگشت به پلن‌ها"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Simulator Content */}
            <div className="ds-panel-body flex-1 space-y-4">
              <Card nested className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-role-secondary">بسته انتخابی:</span>
                  <span className="font-bold text-role-primary">{selectedPlan.title}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-role-secondary">مبلغ قابل تایید:</span>
                  <span className="font-bold font-mono text-role-primary">{selectedPlan.formattedPrice} تومان</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-role-secondary">شناسه تراکنش:</span>
                  <span dir="ltr" className="font-mono text-role-primary text-xs break-all">{authority}</span>
                </div>
              </Card>

              <div className="text-sm text-role-secondary leading-relaxed">
                <p>
                  این شبیه‌ساز تنها در محیط توسعه فعال است و هیچ‌گونه شماره کارت، رمز دوم یا کد اعتبارسنجی بانکی دریافت نمی‌کند. برای تکمیل چرخه و ارسال درخواست تایید به سرور، دکمه زیر را کلیک نمایید.
                </p>
              </div>

              {paymentError && (
                <div 
                  role="alert" 
                  aria-live="assertive"
                  className="ds-form-error"
                >
                  <AlertCircle className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
                  <span>{paymentError}</span>
                </div>
              )}
            </div>

            {/* Pinned Actions Footer */}
            <div className="ds-panel-actions">
              <Button variant="secondary" onClick={() => setStep('plans')} disabled={isLoading}>
                انصراف و بازگشت
              </Button>
              <Button variant="primary" onClick={handleVerifyPayment} loading={isLoading}>
                <CheckCircle2 aria-hidden="true" />
                <span>تایید پرداخت شبیه‌سازی‌شده</span>
              </Button>
              <span className="sr-only" aria-live="polite">{isLoading && 'در حال تایید با سرور...'}</span>
            </div>
          </div>
        )}

        {/* STEP 3: PAYMENT SUCCESS RECEIPT */}
        {step === 'success' && receiptData && (
          <div 
            role="status" 
            aria-live="polite" 
            className="ds-panel-body flex-1 text-center space-y-4"
          >
            <div className="w-12 h-12 radius-control bg-success-subtle text-success flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <Badge>
                گذرنامهٔ فصل فعال شد
              </Badge>
              <h2 id="payment-success-title" className="text-2xl font-bold text-role-primary">
                پرداخت با موفقیت انجام شد
              </h2>
              <p id="payment-success-desc" className="text-sm text-role-secondary max-w-md mx-auto leading-relaxed">
                ساخت فصل و هدف تازه و درس‌های راهنما تا پایان اعتبار گذرنامه باز است.
              </p>
            </div>

            {/* Official Digital Receipt */}
            <Card nested layout="copy" className="max-w-md mx-auto space-y-3 font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="text-role-muted font-sans">شماره پیگیری تراکنش (RefID):</span>
                <span dir="ltr" className="text-role-primary font-bold break-all">{receiptData.refId}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-role-muted font-sans">طرح اشتراک:</span>
                <span className="text-role-primary font-sans font-bold">{selectedPlan.title}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-role-muted font-sans">مبلغ پرداخت شده:</span>
                <span className="text-role-primary font-bold">{selectedPlan.formattedPrice} تومان</span>
              </div>
              {receiptData.cardPan && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-role-muted font-sans">شماره کارت:</span>
                  <span dir="ltr">{receiptData.cardPan}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-role-muted font-sans">زمان ثبت:</span>
                <span dir="ltr">{receiptData.date}</span>
              </div>
            </Card>

            <Button variant="primary" onClick={onClose}>
              ورود به میدان نبرد با اشتراک ویژه
            </Button>
          </div>
        )}

    </Dialog>
  );
};

