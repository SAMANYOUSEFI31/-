import React from 'react';
import { CreditCard } from 'lucide-react';
import type { UserProfile } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { civilDateInTimeZone, formatPersianDate, getDeviceTimeZone } from '../../../../shared/utils/dateUtils';
import {
  FREE_SEASON_DAYS,
  GUIDE_LANDING_DAYS,
  hasUsablePass,
  resolveOfferStatus,
  type OfferStatus,
} from '../../../../shared/offer/entitlement';
import { getPlanById } from '../../../../shared/config/plans';
import { Alert, Button } from '../../../design-system';

export interface SubscriptionPanelProps {
  userProfile: UserProfile;
  onOpenPaymentModal: () => void;
  /** Injectable clock for tests and screenshots. */
  now?: Date;
}

/** ADR-040: what never needs a pass. Season and goal creation after the first season are not here. */
const ALWAYS_FREE = [
  `فصل اول تا ${toPersianDigits(FREE_SEASON_DAYS)} روز، با اهدافش`,
  'ثبت روزهای فصل باز و تیک اهداف موجود',
  'مرورها، مسیر و کل سوابق',
  'همگام‌سازی بین دستگاه‌ها و کار آفلاین',
  'خروجی داده و حذف حساب',
];

function persianDate(iso: string | null): string {
  if (!iso) return '';
  return formatPersianDate(civilDateInTimeZone(new Date(iso), getDeviceTimeZone()));
}

function planName(offer: OfferStatus): string {
  if (offer.pass === 'none') return 'بدون گذرنامه';
  const title = (offer.planId && getPlanById(offer.planId)?.title) || 'گذرنامهٔ فصل';
  if (offer.pass === 'paused') return `${title} (در مکث)`;
  if (offer.pass === 'ended') return `${title} (تمام شده)`;
  return title;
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
 * Cycle Pass status in one place (ADR-040): plan, exact end date, days left, pause, what stays free
 * and what needs a pass. Passes are prepaid with manual renewal, so there is nothing to cancel.
 * Visual redesign and the pause control are step الف۳ of the five-wave plan.
 */
export const SubscriptionPanel: React.FC<SubscriptionPanelProps> = ({ userProfile, onOpenPaymentModal, now }) => {
  const offer = resolveOfferStatus(userProfile, now);
  const active = hasUsablePass(offer);

  return (
    <section
      id="subscription-panel"
      aria-labelledby="subscription-panel-title"
      className="surface-z2 border-standard radius-container p-4 space-y-4"
    >
      <h4 id="subscription-panel-title" className="text-sm font-bold text-role-primary inline-flex items-center gap-2 leading-none">
        <CreditCard className="w-4 h-4 text-role-secondary" aria-hidden />
        گذرنامهٔ فصل
      </h4>

      <div className="space-y-2">
        <Row label="طرح فعلی" value={planName(offer)} />
        {active && offer.endsAt ? <Row label="تاریخ پایان" value={persianDate(offer.endsAt)} /> : null}
        {active && offer.daysLeft !== null ? (
          <Row label="باقی‌مانده" value={`${toPersianDigits(offer.daysLeft)} روز`} />
        ) : null}
        {offer.pass === 'paused' && offer.pauseEndsAt ? (
          <Row label="پایان خودکار مکث" value={persianDate(offer.pauseEndsAt)} />
        ) : null}
        {offer.guide === 'landing' ? (
          <Row label="خواندن درس‌ها تا" value={`${persianDate(offer.landingEndsAt)} (${toPersianDigits(offer.landingDaysLeft)} روز)`} />
        ) : null}
      </div>

      {active && offer.endingSoon ? (
        <Alert intent="info" title={`${toPersianDigits(offer.daysLeft)} روز تا پایان گذرنامه مانده`}>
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
        <p className="text-xs font-bold text-role-primary pt-1">بدون گذرنامه فقط این‌ها بسته است</p>
        <p className="text-xs text-role-secondary leading-relaxed text-start">
          ساخت فصل تازه و هدف تازه پس از فصل اول. درس‌های راهنما {toPersianDigits(GUIDE_LANDING_DAYS)} روز پس از
          پایان گذرنامه هنوز خواندنی‌اند و علامت خواندن بسته می‌شود؛ بعد از آن درس روز اول و قوانین باز می‌مانند.
        </p>
      </div>

      <Button variant="secondary" fullWidth onClick={onOpenPaymentModal}>
        {offer.pass === 'none' ? 'مشاهدهٔ گذرنامه‌ها' : 'تمدید دستی'}
      </Button>
    </section>
  );
};
