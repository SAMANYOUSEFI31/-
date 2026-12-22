import { Award, CheckCircle2 } from 'lucide-react';
import type { DailyComputed } from '../../../../shared/types';
import { PILLAR_COUNT } from '../../../../shared/engine/bushidoCalculations';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { HeroPanel, Progress } from '../../../design-system';
import { DayHorizon } from './DayHorizon';

/**
 * «نوار وضعیت روز» (PRD 2.1, ADR-039 hero): the Battlefield's one status panel. The title says the
 * day's state (n of 4 pillars → «روز استاندارد» → «روز پیشرو»), one calm coach line says what is
 * next, the stepped bar and the horizon repeat it without a number score.
 */
export function DayStatusHero({
  computed,
  isFuture = false,
  isClosed = false,
  lastActionAt = 0,
}: {
  computed: DailyComputed;
  isFuture?: boolean;
  /** The season is archived: its pillars are locked, so no line asks for one (the banner says why). */
  isClosed?: boolean;
  /** When the user last tapped something that can change today's tier (drives the one-time halo). */
  lastActionAt?: number;
}) {
  const { pillarsDoneCount, isStandard, isMastery, l1Truth } = computed;
  const intent = isMastery ? 'reward' : isStandard ? 'success' : 'neutral';
  const title = isMastery ? (
    <><Award aria-hidden="true" />روز پیشرو</>
  ) : isStandard ? (
    <><CheckCircle2 aria-hidden="true" />روز استاندارد</>
  ) : isFuture ? (
    'هنوز نرسیده'
  ) : l1Truth === 'unlogged' ? (
    'ثبت‌نشده'
  ) : (
    <span>{toPersianDigits(pillarsDoneCount)} از {toPersianDigits(PILLAR_COUNT)} پایه</span>
  );
  return (
    <HeroPanel
      id="battlefield-day-status"
      label="وضعیت روز"
      visual={<DayHorizon pillarsDone={pillarsDoneCount} mastery={isMastery} lastActionAt={lastActionAt} />}
      intent={intent}
      title={title}
      message={isClosed ? undefined : <span id="battlefield-coach-commentary">{computed.coachStatusLabel}</span>}
      footer={
        <Progress
          value={pillarsDoneCount}
          max={PILLAR_COUNT}
          segments={PILLAR_COUNT}
          intent={intent}
          aria-label="پایه‌های انجام‌شده"
        />
      }
    />
  );
}
