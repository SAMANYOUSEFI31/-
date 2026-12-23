import React from 'react';
import { CalendarClock, Ticket } from 'lucide-react';
import type { UserProfile } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import {
  FREE_SEASON_DAYS,
  GUIDE_LANDING_DAYS,
  hasUsablePass,
  resolveOfferStatus,
  type OfferStatus,
} from '../../../../shared/offer/entitlement';
import { getPlanById } from '../../../../shared/config/plans';
import { Button, Card, List, ListRow, SectionHeader } from '../../../design-system';
import { InlineNotice } from '../../../shared/components/feedback/InlineNotice';
import { Disclosure } from '../../../shared/components/layout/Disclosure';

export interface SubscriptionPanelProps {
  userProfile: UserProfile;
  onOpenPaymentModal: () => void;
  /** Injectable clock for tests and screenshots. */
  now?: Date;
}

/** ADR-047: what never needs a pass. Opening months after the free one is not here. */
export const ALWAYS_FREE = [
  `ماه اول فصل اول، ${toPersianDigits(FREE_SEASON_DAYS)} روز، با اهدافش`,
  'ثبت همهٔ روزها و تیک اهداف موجود',
  'مرورها، مسیر، کارت فصل و کل سوابق',
  'همگام‌سازی بین دستگاه‌ها و کار آفلاین',
  'نسخهٔ پشتیبان داده‌ها و حذف حساب',
];

function planName(offer: OfferStatus): string {
  if (offer.pass === 'none') return 'بدون گذرنامه';
  const title = (offer.planId && getPlanById(offer.planId)?.title) || 'گذرنامهٔ فصل';
  if (offer.pass === 'ended') return `${title} (تمام شده)`;
  return title;
}

function Fact({ label, value, id }: { label: string; value: React.ReactNode; id?: string }) {
  return (
    <ListRow className="ds-row-item ds-row-static" id={id}>
      <span className="ds-row-item__meta flex-1 text-start">{label}</span>
      <span className="ds-row-item__title text-end">{value}</span>
    </ListRow>
  );
}

/**
 * «گذرنامهٔ فصل» in «حساب» (ADR-047). Settings page type (ADR-039 §1): section header outside the
 * card, facts as rows, one notice when the last opened month ends soon, and what stays free behind
 * one disclosure. A pass is counted in season months, prepaid with manual renewal, so there is
 * nothing to cancel or pause. Amber never appears here: a pass is not a reward.
 */
export const SubscriptionPanel: React.FC<SubscriptionPanelProps> = ({ userProfile, onOpenPaymentModal, now }) => {
  const offer = resolveOfferStatus(userProfile, now);
  const active = hasUsablePass(offer);

  return (
    <section id="subscription-panel" aria-labelledby="subscription-panel-title" className="space-y-2">
      <SectionHeader id="subscription-panel-title" icon={<Ticket aria-hidden="true" />} title="گذرنامهٔ فصل" />
      <Card className="space-y-4">
        <List aria-label="وضعیت گذرنامه">
          <Fact id="pass-plan-row" label="وضعیت" value={planName(offer)} />
          {active ? (
            <Fact id="pass-months-row" label="ماه‌های بازنشده" value={offer.monthsLeft > 0 ? `${toPersianDigits(offer.monthsLeft)} ماه` : 'ندارد'} />
          ) : null}
          {active && offer.daysLeft !== null && offer.openThrough ? (
            <Fact id="pass-open-row" label="ماه‌های بازشده تا" value={formatPersianDate(offer.openThrough)} />
          ) : null}
          {offer.landingEndsOn ? (
            <Fact
              label="خواندن درس‌ها تا"
              value={`${formatPersianDate(offer.landingEndsOn)} (${toPersianDigits(offer.landingDaysLeft)} روز)`}
            />
          ) : null}
        </List>

        {offer.monthsLeft > 0 ? (
          <p className="ds-list-note" id="pass-months-note">
            هر ماه وقتی باز شود از گذرنامه کم می‌شود. بین دو فصل چیزی نمی‌سوزد.
          </p>
        ) : null}

        {offer.endingSoon ? (
          <InlineNotice id="pass-ending-notice" icon={CalendarClock} title={`${toPersianDigits(offer.daysLeft)} روز تا پایان آخرین ماه باز مانده`}>
            اگر می‌خواهی ادامه بدهی، تمدید دستی کن. اگر نه، کاری لازم نیست.
          </InlineNotice>
        ) : null}

        <Button variant={offer.pass === 'none' || offer.pass === 'ended' ? 'primary' : 'secondary'} fullWidth type="button" id="pass-open-plans-btn" onClick={onOpenPaymentModal}>
          {offer.pass === 'none' ? 'دیدن گذرنامه‌ها' : 'تمدید دستی'}
        </Button>

        <Disclosure summary="بی‌گذرنامه چه چیزی باز است" id="pass-free-disclosure">
          <div className="space-y-3 p-3 pt-0">
            <ul className="text-sm text-role-secondary leading-relaxed list-disc ps-5 space-y-1">
              {ALWAYS_FREE.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-sm text-role-secondary leading-relaxed text-start">
              فقط ماه‌های پس از ماه اول رایگان، و هدف تازه وقتی فصلی باز نیست، گذرنامه می‌خواهد. پرداخت پیش از
              دوره است و برداشت خودکار ندارد، پس چیزی برای لغو نیست. درس‌های راهنما{' '}
              {toPersianDigits(GUIDE_LANDING_DAYS)} روز پس از پایان آخرین ماه باز هنوز خواندنی‌اند.
            </p>
          </div>
        </Disclosure>
      </Card>
    </section>
  );
};
