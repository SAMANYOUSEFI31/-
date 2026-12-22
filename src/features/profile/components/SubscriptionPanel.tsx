import React, { useState } from 'react';
import { CalendarClock, Pause, Play, Ticket } from 'lucide-react';
import type { Cycle, UserProfile } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { civilDateInTimeZone, formatPersianDate, getDeviceTimeZone } from '../../../../shared/utils/dateUtils';
import {
  decidePause,
  pauseSeasonFacts,
  FREE_SEASON_DAYS,
  GUIDE_LANDING_DAYS,
  hasUsablePass,
  PASS_PAUSE_MAX_DAYS,
  PAUSE_REFUSAL_MESSAGES_FA,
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
  /** The user's seasons: the pause is only offered between two seasons (ADR-040). */
  cycles?: Cycle[];
  /** Logical today (cutoff applied), sent with a pause so the server judges the same day. */
  logicalToday?: string;
  authToken?: string | null;
  /** The server's updated user after a pause or resume. */
  onPassUpdated?: (user: UserProfile) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  /** Injectable clock for tests and screenshots. */
  now?: Date;
}

/** ADR-040: what never needs a pass. Season and goal creation after the first season are not here. */
export const ALWAYS_FREE = [
  `فصل اول تا ${toPersianDigits(FREE_SEASON_DAYS)} روز، با اهدافش`,
  'ثبت روزهای فصل باز و تیک اهداف موجود',
  'مرورها، مسیر، کارت فصل و کل سوابق',
  'همگام‌سازی بین دستگاه‌ها و کار آفلاین',
  'نسخهٔ پشتیبان داده‌ها و حذف حساب',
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

function Fact({ label, value, id }: { label: string; value: React.ReactNode; id?: string }) {
  return (
    <ListRow className="ds-row-item ds-row-static" id={id}>
      <span className="ds-row-item__meta flex-1 text-start">{label}</span>
      <span className="ds-row-item__title text-end">{value}</span>
    </ListRow>
  );
}

/**
 * «گذرنامهٔ فصل» in «بیشتر» › حساب (ADR-040, الف۳). Settings page type (ADR-039 §1): section
 * header outside the card, facts as rows, one notice when the pass ends soon, the pause between
 * two seasons as a plain control, and what stays free behind one disclosure. Passes are prepaid
 * with manual renewal, so there is nothing to cancel. Amber never appears here: a pass is not a reward.
 */
export const SubscriptionPanel: React.FC<SubscriptionPanelProps> = ({
  userProfile,
  onOpenPaymentModal,
  cycles = [],
  logicalToday,
  authToken = null,
  onPassUpdated,
  onShowToast,
  now,
}) => {
  const [busy, setBusy] = useState(false);
  const offer = resolveOfferStatus(userProfile, now);
  const active = hasUsablePass(offer);

  const pause = decidePause(userProfile, pauseSeasonFacts(cycles, logicalToday ?? ''), now);
  const canPause = Boolean(authToken) && pause.allowed;
  const paused = offer.pass === 'paused';

  const callPass = async (path: '/api/pass/pause' | '/api/pass/resume', done: string) => {
    if (!authToken || busy) return;
    setBusy(true);
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(logicalToday ? { clientLogicalToday: logicalToday } : {}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.user) {
        onShowToast?.(body?.messageFa || 'تغییر انجام نشد؛ دوباره امتحان کن.', 'error');
        return;
      }
      onPassUpdated?.(body.user as UserProfile);
      onShowToast?.(done, 'success');
    } catch {
      onShowToast?.('اتصال برقرار نشد؛ دوباره امتحان کن.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="subscription-panel" aria-labelledby="subscription-panel-title" className="space-y-2">
      <SectionHeader id="subscription-panel-title" icon={<Ticket aria-hidden="true" />} title="گذرنامهٔ فصل" />
      <Card className="space-y-4">
        <List aria-label="وضعیت گذرنامه">
          <Fact id="pass-plan-row" label="وضعیت" value={planName(offer)} />
          {/* While paused the end date moves one day every day, so only the kept days are a fact. */}
          {active && !paused && offer.endsAt ? <Fact label="تاریخ پایان" value={persianDate(offer.endsAt)} /> : null}
          {active && offer.daysLeft !== null ? (
            <Fact
              id="pass-days-row"
              label={paused ? 'روزهای محفوظ' : 'باقی‌مانده'}
              value={`${toPersianDigits(offer.daysLeft)} روز`}
            />
          ) : null}
          {paused && offer.pauseEndsAt ? <Fact label="پایان خودکار مکث" value={persianDate(offer.pauseEndsAt)} /> : null}
          {offer.guide === 'landing' ? (
            <Fact
              label="خواندن درس‌ها تا"
              value={`${persianDate(offer.landingEndsAt)} (${toPersianDigits(offer.landingDaysLeft)} روز)`}
            />
          ) : null}
        </List>

        {active && offer.endingSoon && !paused ? (
          <InlineNotice id="pass-ending-notice" icon={CalendarClock} title={`${toPersianDigits(offer.daysLeft)} روز تا پایان گذرنامه مانده`}>
            اگر می‌خواهی ادامه بدهی، تمدید دستی کن. اگر نه، کاری لازم نیست.
          </InlineNotice>
        ) : null}

        {paused ? (
          <div className="space-y-2" id="pass-pause-block">
            <p className="ds-list-note">
              تا پایان مکث از این روزها کم نمی‌شود. با شروع فصل تازه، مکث خودش تمام می‌شود.
            </p>
            <Button variant="secondary" fullWidth type="button" id="pass-resume-btn" disabled={busy} onClick={() => callPass('/api/pass/resume', 'گذرنامه دوباره در جریان است.')}>
              <Play aria-hidden="true" />
              <span>پایان مکث</span>
            </Button>
          </div>
        ) : canPause ? (
          <div className="space-y-2" id="pass-pause-block">
            <p className="ds-list-note">
              بین دو فصل می‌توانی گذرنامه را تا {toPersianDigits(PASS_PAUSE_MAX_DAYS)} روز نگه داری تا روزهایش نسوزد؛ در هر فاصله یک بار.
            </p>
            <Button variant="secondary" fullWidth type="button" id="pass-pause-btn" disabled={busy} onClick={() => callPass('/api/pass/pause', 'گذرنامه در مکث است.')}>
              <Pause aria-hidden="true" />
              <span>مکث گذرنامه</span>
            </Button>
          </div>
        ) : active && 'reason' in pause && pause.reason === 'paused_this_gap' ? (
          <p className="ds-list-note" id="pass-pause-used">
            {PAUSE_REFUSAL_MESSAGES_FA.paused_this_gap}
          </p>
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
              فقط ساخت فصل تازه و هدف تازه پس از فصل اول گذرنامه می‌خواهد. پرداخت پیش از دوره است و برداشت
              خودکار ندارد، پس چیزی برای لغو نیست. درس‌های راهنما {toPersianDigits(GUIDE_LANDING_DAYS)} روز پس از
              پایان گذرنامه هنوز خواندنی‌اند.
            </p>
          </div>
        </Disclosure>
      </Card>
    </section>
  );
};
