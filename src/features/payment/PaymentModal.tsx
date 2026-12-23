import React, { useLayoutEffect, useState } from 'react';
import { Badge, Button, DialogActions, DialogBody, DialogHeader, List, ListRow, OptionButton } from '../../design-system';
import { UserProfile, SubscriptionPlan } from '../../../shared/types';
import { PLANS, perMonthToman } from '../../../shared/config/plans';
import { resolveOfferStatus } from '../../../shared/offer/entitlement';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { formatPersianPrice, toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { Dialog } from '../../shared/components/overlay/Dialog';
import type { AuthoritativePaymentReceipt } from './paymentValidation';
import { confirmPayment } from './confirmPayment';
import { readPendingPayment, rememberPendingPayment } from './pendingPayment';
import { readSessionToken } from '../../shared/auth/sessionTokenStore';
import { Ticket, Check, CreditCard, CheckCircle2, AlertCircle, X, FlaskConical } from 'lucide-react';

interface PaymentModalProps {
  userProfile: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onUpgradeSuccess: (updatedProfile: UserProfile) => void;
  /** The purchase the gateway just sent the payer back from: the dialog opens on its result. */
  returnedAuthority?: string | null;
  /** What a pass would open for this account now, in finished sentences (src/app/passGateClient.ts). */
  outcomeOf: (plan: SubscriptionPlan) => { coversFa: string | null; whenFa: string };
  onOpenReminder: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  userProfile,
  isOpen,
  onClose,
  onUpgradeSuccess,
  returnedAuthority = null,
  outcomeOf,
  onOpenReminder
}) => {
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [step, setStep] = useState<'plans' | 'simulator' | 'checking' | 'success'>('plans');
  const [isLoading, setIsLoading] = useState(false);
  const [authority, setAuthority] = useState<string>('');
  const [paymentError, setPaymentError] = useState('');
  const [receiptData, setReceiptData] = useState<AuthoritativePaymentReceipt | null>(null);
  const [paidProfile, setPaidProfile] = useState<UserProfile | null>(null);

  // Every opening is a new purchase: no plan chosen for the user, first step, no old error (offer.md §2).
  useLayoutEffect(() => {
    if (!isOpen) return;
    setSelectedPlan(null);
    setStep('plans');
    setIsLoading(false);
    setAuthority('');
    setPaymentError('');
    setReceiptData(null);
    setPaidProfile(null);
    // An open purchase comes first: its result, not a second payment for the same thing.
    const open = returnedAuthority ?? readPendingPayment(userProfile.id);
    if (!open) return;
    setStep('checking');
    setAuthority(open);
    void handleVerifyPayment(open);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per opening
  }, [isOpen]);

  const selectPlan = (plan: SubscriptionPlan) => {
    setSelectedPlan(plan);
    setPaymentError('');
  };

  const backToPlans = () => {
    setStep('plans');
    setAuthority('');
    setPaymentError('');
  };

  const titleId =
    step === 'plans'
      ? 'payment-modal-title'
      : step === 'simulator'
      ? 'payment-simulator-title'
      : step === 'checking'
      ? 'payment-checking-title'
      : 'payment-success-title';
  const descriptionId =
    step === 'plans'
      ? 'payment-modal-desc'
      : step === 'simulator'
      ? 'payment-simulator-desc'
      : step === 'checking'
      ? 'payment-checking-desc'
      : 'payment-success-desc';

  const handlePlanKeyDown = (e: React.KeyboardEvent, index: number) => {
    const radios = e.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = (index + 1) % PLANS.length;
      selectPlan(PLANS[nextIndex]);
      radios?.[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = (index - 1 + PLANS.length) % PLANS.length;
      selectPlan(PLANS[prevIndex]);
      radios?.[prevIndex]?.focus();
    }
  };

  const handleStartPayment = async () => {
    if (!selectedPlan) return;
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
          description: `خرید ${selectedPlan.title}`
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
          rememberPendingPayment(userProfile.id, data.authority);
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
        setPaymentError(data.messageFa || data.message || 'ارتباط با درگاه پرداخت برقرار نشد؛ دوباره امتحان کن.');
      }
    } catch (err) {
      console.error('Payment request error:', err);
      setPaymentError('اتصال برقرار نشد و پرداختی انجام نشد؛ اینترنت را بررسی کن و دوباره امتحان کن.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyPayment = async (target: string) => {
    if (!target) {
      setPaymentError('شناسهٔ پرداخت پیدا نشد.');
      return;
    }

    setIsLoading(true);
    setPaymentError('');
    const result = await confirmPayment(target, userProfile);
    setIsLoading(false);

    if (result.status === 'paid') {
      // Validated strictly against server authoritative response
      setReceiptData(result.receipt);
      setPaidProfile(result.user);
      setStep('success');
      onUpgradeSuccess(result.user);
      soundFX.playMastery();
      haptics.masterySuccess();
      return;
    }
    // Settled without a purchase: back to the passes. A reminder nobody asked about stays silent.
    if (result.status !== 'unknown') setStep('plans');
    if (result.status === 'not_paid' && !returnedAuthority) return;
    setPaymentError(result.messageFa);
    haptics.warningAlert();
  };

  // The receipt states what the server stored, not what was expected before paying.
  const paidOffer = paidProfile ? resolveOfferStatus(paidProfile) : null;
  const openedThrough = paidOffer && paidOffer.daysLeft !== null ? paidOffer.openThrough : null;
  const receiptPlan = PLANS.find((plan) => plan.id === receiptData?.planId);

  // Outside the scrolling body: on a phone the plans fill the dialog and an error at their end is
  // cut off exactly when it matters.
  const errorNotice = paymentError ? (
    <div className="ds-dialog-error">
      <div role="alert" aria-live="assertive" className="ds-form-error">
        <AlertCircle className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
        <span>{paymentError}</span>
      </div>
    </div>
  ) : null;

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
            {/* Dialog anatomy (ADR-039): neutral icon, title, one line; close at the end edge. No crown, no amber: a pass is not a reward. */}
            <DialogHeader
              titleId="payment-modal-title"
              title="گذرنامهٔ فصل"
              icon={<Ticket aria-hidden="true" />}
              descriptionId="payment-modal-desc"
              description="ثبت، مرور و سوابق همیشه رایگان است. گذرنامه ماه‌های پس از ماه رایگان و درس‌های راهنما را باز می‌کند."
              trailing={
                <Button variant="icon" onClick={onClose} disabled={isLoading} title="بستن" aria-label="بستن">
                  <X aria-hidden="true" />
                </Button>
              }
            />

            <DialogBody className="flex-1 space-y-4 overflow-y-auto overscroll-contain">
              {/* Plan Cards as accessible Radio Group */}
              <div 
                role="radiogroup" 
                aria-label="انتخاب گذرنامه"
                className="grid gap-3"
              >
                {PLANS.map((plan, index) => {
                  const isSelected = selectedPlan?.id === plan.id;
                  const { coversFa } = outcomeOf(plan);
                  return (
                    <OptionButton
                      layout="tile"
                      key={plan.id}
                      role="radio"
                      tabIndex={isSelected || (!selectedPlan && index === 0) ? 0 : -1}
                      disabled={isLoading}
                      aria-checked={isSelected}
                      onClick={() => selectPlan(plan)}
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
                          </span>
                        </span>
                        <span className="text-xs text-role-secondary font-normal">
                          {toPersianDigits(plan.seasonMonths)} ماهِ ۳۰روزهٔ فصل؛ هر ماه {formatPersianPrice(perMonthToman(plan))}
                        </span>
                        {coversFa ? <span className="text-sm text-role-primary font-normal">{coversFa}</span> : null}
                      </span>
                    </OptionButton>
                  );
                })}
              </div>

              <p id="payment-outcome" className="text-sm text-role-primary leading-relaxed">{outcomeOf(PLANS[0]).whenFa}</p>

              {/* Both passes open the same things (offer.md §2), so the list is said once. */}
              <div className="space-y-2" id="payment-pass-features">
                <p className="text-sm font-bold text-role-primary">هر دو گذرنامه یک چیز را باز می‌کنند</p>
                <ul className="grid gap-1 text-sm text-role-secondary leading-relaxed">
                  {PLANS[0].features.map((feat) => (
                    <li key={feat} className="flex items-baseline gap-2">
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-sm text-role-secondary leading-relaxed">
                پرداخت یک‌باره است و خودکار تمدید نمی‌شود.
              </p>
            </DialogBody>

            {errorNotice}
            <DialogActions>
              <Button variant="primary" onClick={handleStartPayment} loading={isLoading} disabled={!selectedPlan}>
                <CreditCard aria-hidden="true" />
                <span>{selectedPlan ? `پرداخت ${selectedPlan.formattedPrice} تومان` : 'پرداخت'}</span>
              </Button>
              <Button variant="ghost" onClick={onClose} disabled={isLoading}>
                انصراف
              </Button>
              <span className="sr-only" aria-live="polite">{isLoading && 'در حال اتصال به درگاه...'}</span>
            </DialogActions>
          </div>
        )}

        {/* STEP 2: ISOLATED DEV SIMULATOR (Clearly labelled, zero realistic banking inputs) */}
        {step === 'simulator' && selectedPlan && (
          <div className="flex flex-col flex-1 overflow-hidden min-h-0">
            <DialogHeader
              titleId="payment-simulator-title"
              title={
                <span className="inline-flex flex-wrap items-center gap-2">
                  شبیه‌ساز پرداخت
                  <Badge>آزمایشی</Badge>
                </span>
              }
              icon={<FlaskConical aria-hidden="true" />}
              descriptionId="payment-simulator-desc"
              description="فقط برای آزمایش؛ در نسخهٔ عمومی نیست."
              trailing={
                <Button variant="icon" onClick={backToPlans} disabled={isLoading} title="بازگشت" aria-label="بازگشت">
                  <X aria-hidden="true" />
                </Button>
              }
            />

            <DialogBody className="flex-1 space-y-4 overflow-y-auto overscroll-contain">
              <List aria-label="تراکنش">
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">گذرنامه</span>
                  <span className="ds-row-item__title">{selectedPlan.title}</span>
                </ListRow>
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">مبلغ</span>
                  <span className="ds-row-item__title">{selectedPlan.formattedPrice} تومان</span>
                </ListRow>
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">شناسهٔ تراکنش</span>
                  <span dir="ltr" className="ds-row-item__title font-mono break-all">{authority}</span>
                </ListRow>
              </List>

              <div className="text-sm text-role-secondary leading-relaxed">
                <p>
                  پولی جابه‌جا نمی‌شود و اطلاعات کارت پرسیده نمی‌شود. با تأیید، سرور همین خرید را ثبت و گذرنامه را صادر می‌کند.
                </p>
              </div>
            </DialogBody>

            {errorNotice}
            <DialogActions>
              <Button variant="primary" onClick={() => handleVerifyPayment(authority)} loading={isLoading}>
                <CheckCircle2 aria-hidden="true" />
                <span>تأیید پرداخت شبیه‌سازی‌شده</span>
              </Button>
              <Button variant="ghost" onClick={backToPlans} disabled={isLoading}>
                بازگشت
              </Button>
              <span className="sr-only" aria-live="polite">{isLoading && 'در حال تأیید با سرور...'}</span>
            </DialogActions>
          </div>
        )}

        {/* AFTER THE GATEWAY: the server asks the gateway; unclear is said as unclear, never as failed. */}
        {step === 'checking' && (
          <div className="flex flex-col flex-1 overflow-hidden min-h-0">
            <DialogHeader
              titleId="payment-checking-title"
              title={isLoading ? 'در حال بررسی پرداخت' : 'نتیجهٔ پرداخت هنوز معلوم نیست'}
              icon={<CreditCard aria-hidden="true" />}
              descriptionId="payment-checking-desc"
              description={
                isLoading
                  ? 'نتیجه را از درگاه می‌پرسیم؛ چند ثانیه طول می‌کشد.'
                  : 'اگر پرداخت کرده‌ای، دوباره پرداخت نکن. نتیجه که برسد، گذرنامه خودش فعال می‌شود.'
              }
            />
            {errorNotice}
            <DialogActions>
              <Button variant="primary" onClick={() => handleVerifyPayment(authority)} loading={isLoading}>
                بررسی دوباره
              </Button>
              <Button variant="ghost" onClick={onClose} disabled={isLoading}>
                بستن
              </Button>
              <span className="sr-only" aria-live="polite">{isLoading && 'در حال بررسی پرداخت...'}</span>
            </DialogActions>
          </div>
        )}

        {/* STEP 3: PAYMENT SUCCESS RECEIPT — same dialog anatomy; the receipt is a list of facts. */}
        {step === 'success' && receiptData && (
          <div className="flex flex-col flex-1 overflow-hidden min-h-0" role="status" aria-live="polite">
            <DialogHeader
              titleId="payment-success-title"
              title="گذرنامهٔ فصل فعال شد"
              icon={<CheckCircle2 aria-hidden="true" />}
              descriptionId="payment-success-desc"
              description={
                openedThrough
                  ? `فصل تا ${formatPersianDate(openedThrough)} باز است و همهٔ درس‌های راهنما هم باز شد.`
                  : 'همهٔ درس‌های راهنما باز شد. ماه‌ها تا وقتی باز نشوند در گذرنامه می‌مانند.'
              }
            />
            <DialogBody className="flex-1 overflow-y-auto overscroll-contain">
              <List aria-label="رسید پرداخت" id="payment-receipt">
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">شمارهٔ پیگیری</span>
                  <span dir="ltr" className="ds-row-item__title font-mono break-all">{receiptData.refId}</span>
                </ListRow>
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">گذرنامه</span>
                  <span className="ds-row-item__title">{receiptPlan?.title ?? 'گذرنامهٔ فصل'}</span>
                </ListRow>
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">مبلغ</span>
                  <span className="ds-row-item__title">{formatPersianPrice(receiptData.amount)}</span>
                </ListRow>
                {paidOffer ? (
                  <ListRow className="ds-row-item ds-row-static">
                    <span className="ds-row-item__meta flex-1 text-start">ماه‌های بازنشده</span>
                    <span className="ds-row-item__title">
                      {paidOffer.monthsLeft > 0 ? `${toPersianDigits(paidOffer.monthsLeft)} ماه` : 'ندارد'}
                    </span>
                  </ListRow>
                ) : null}
                {receiptData.cardPan && (
                  <ListRow className="ds-row-item ds-row-static">
                    <span className="ds-row-item__meta flex-1 text-start">کارت</span>
                    <span dir="ltr" className="ds-row-item__title font-mono">{receiptData.cardPan}</span>
                  </ListRow>
                )}
                <ListRow className="ds-row-item ds-row-static">
                  <span className="ds-row-item__meta flex-1 text-start">زمان</span>
                  <span className="ds-row-item__title">{receiptData.date}</span>
                </ListRow>
              </List>
              {openedThrough ? (
                <p className="ds-list-note">اگر یادآور تقویم گذاشته‌ای، با ماه‌های تازه جلو نمی‌رود؛ یکی تازه بساز.</p>
              ) : null}
            </DialogBody>
            <DialogActions>
              <Button variant="primary" onClick={onClose}>
                بستن
              </Button>
              {openedThrough ? (
                <Button variant="ghost" id="payment-reminder-btn" onClick={onOpenReminder}>
                  یادآور تازه
                </Button>
              ) : null}
            </DialogActions>
          </div>
        )}

    </Dialog>
  );
};

