import React from 'react';
import { CreditCard } from 'lucide-react';
import type { UserProfile } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { civilDateInTimeZone, formatPersianDate, getDeviceTimeZone } from '../../../../shared/utils/dateUtils';
import { GUIDE_LANDING_DAYS, resolveOfferStatus, type OfferStatus } from '../../../../shared/offer/entitlement';
import { Alert, Button } from '../../../design-system';

export interface SubscriptionPanelProps {
  userProfile: UserProfile;
  onOpenPaymentModal: () => void;
  /** Injectable clock for tests and screenshots. */
  now?: Date;
}

const ALWAYS_FREE = [
  'ثبت روزانه، چرخه‌ها و ساخت چرخهٔ بعدی',
  'اهداف، مرورها و کل تاریخچه',
  'همگام‌سازی بین دستگاه‌ها و کار آفلاین',
  'خروجی JSON و CSV',
];

function persianDate(iso: string | null): string {
  if (!iso) return '';
  return formatPersianDate(civilDateInTimeZone(new Date(iso), getDeviceTimeZone()));
}

function planName(offer: OfferStatus): string {
  if (offer.plan === 'vip') return 'سامورایی VIP (همراه راهنما)';
  if (offer.plan === 'guide') return 'راهنمای ماهانه';
  return 'بدون اشتراک';
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-role-secondary">{label}</span>
      <span className="font-bold text-role-primary text-end">{value}</span>
    </div>
  );
}

/**
 * Subscription status in one place: plan, exact end date, days left, what stays free and what
 * stops. Plans are prepaid with manual renewal, so there is nothing to cancel.
 */
export const SubscriptionPanel: React.FC<SubscriptionPanelProps> = ({ userProfile, onOpenPaymentModal, now }) => {
  const offer = resolveOfferStatus({
    isVip: userProfile.isVip,
    vipExpiresAt: userProfile.vipExpiresAt ?? null,
    bootcampExpiresAt: userProfile.bootcampExpiresAt ?? null,
    now,
  });
  const active = offer.plan !== 'none';

  return (
    <section
      id="subscription-panel"
      aria-labelledby="subscription-panel-title"
      className="surface-z2 border-standard radius-container p-4 space-y-4"
    >
      <h4 id="subscription-panel-title" className="text-sm font-bold text-role-primary inline-flex items-center gap-2 leading-none">
        <CreditCard className="w-4 h-4 text-role-secondary" aria-hidden />
        اشتراک
      </h4>

      <div className="space-y-2">
        <Row label="طرح فعلی" value={planName(offer)} />
        {active && offer.endsAt ? <Row label="تاریخ پایان" value={persianDate(offer.endsAt)} /> : null}
        {active && offer.daysLeft !== null ? (
          <Row label="باقی‌مانده" value={`${toPersianDigits(offer.daysLeft)} روز`} />
        ) : null}
        {offer.guide === 'landing' ? (
          <Row label="خواندن درس‌ها تا" value={`${persianDate(offer.landingEndsAt)} (${toPersianDigits(offer.landingDaysLeft)} روز)`} />
        ) : null}
      </div>

      {active && offer.endingSoon ? (
        <Alert intent="info" title={`${toPersianDigits(offer.daysLeft)} روز تا پایان اشتراک مانده`}>
          اگر می‌خواهی ادامه بدهی، تمدید دستی کن. اگر نه، کاری لازم نیست.
        </Alert>
      ) : null}

      <p className="text-xs text-role-secondary leading-relaxed text-start">
        پرداخت پیش از دوره است و برداشت خودکار ندارد. تمدید دستی است، پس چیزی برای لغو وجود ندارد.
      </p>

      <div className="surface-z3 radius-control p-3 space-y-2">
        <p className="text-xs font-bold text-role-primary">همیشه رایگان و دست‌نخورده</p>
        <ul className="text-xs text-role-secondary leading-relaxed list-disc ps-5 space-y-1">
          {ALWAYS_FREE.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="text-xs font-bold text-role-primary pt-1">با پایان اشتراک فقط این بسته می‌شود</p>
        <p className="text-xs text-role-secondary leading-relaxed text-start">
          درس‌های راهنما: {toPersianDigits(GUIDE_LANDING_DAYS)} روز پس از پایان هنوز خواندنی‌اند و علامت خواندن
          بسته می‌شود؛ بعد از آن درس روز اول و قوانین باز می‌مانند.
        </p>
      </div>

      <Button variant="secondary" size="md" fullWidth onClick={onOpenPaymentModal}>
        {active || offer.guide === 'landing' ? 'تمدید دستی' : 'مشاهدهٔ اشتراک‌ها'}
      </Button>
    </section>
  );
};
