import React, { useMemo, useState } from 'react';
import { Star, Target } from 'lucide-react';
import { OverflowMenu, type OverflowMenuItem } from '../../shared/components/overlay/OverflowMenu';
import type { Goal, GoalCheckin, GoalHabit } from '../../../shared/types';
import { dueGoalsForHabitOn, goalHabitDayKind, goalsCountingHabitOn, type GoalHabitLinkLike } from '../../../shared/engine/goalsEngine';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';

import { MissionField } from './MissionField';
import { emptyMission, missionTextIssue, type MissionDraft } from './missionGoal';
import { Badge, Button, ButtonLink, Card, List, ListRow, RowButton, SectionHeader, StatusMark } from '../../design-system';

export interface GoalsTodayBlockProps {
  goals: Goal[];
  habits: GoalHabit[];
  checkins: GoalCheckin[];
  /** M2: habit ↔ goal links. */
  links?: GoalHabitLinkLike[];
  selectedDate: string;
  today: string;
  isLocked?: boolean;
  onToggleDone: (habit: GoalHabit, date: string) => void;
  onMarkMissed: (habit: GoalHabit, date: string) => void;
  /** «نشد» → «ثبت‌نشده» directly from the «⋯» menu (no detour through «انجام»). */
  onClearMissed?: (habit: GoalHabit, date: string) => void;
  onOpenGoals?: () => void;
  /** The day's effective mission (ADR-038 §2): one due habit = itself; many = the user's pick. */
  missionHabitId?: string | null;
  /** Picks a habit as «مأموریت امروز» (writes `DailyLog.focusGoalHabitId`). Absent = no pick here. */
  onPinMission?: (habit: GoalHabit) => void;
  /** The day is already standard: finishing the mission makes it «روز پیشرو» (sound/haptic only). */
  dayIsStandard?: boolean;
  /** Ids and title for a second place this block appears (goal detail, PRD 3.2). */
  idPrefix?: string;
  title?: string;
  /** Goal detail: nothing due today = no block (the Battlefield keeps its one-line invitation). */
  hideWhenEmpty?: boolean;
  /**
   * Add a step in place (ADR-041 §4): offered only for today, unlocked, with nothing due.
   * Resolves to false when nothing was stored, so the text stays. Absent = no field.
   */
  onQuickAddMission?: (input: MissionDraft) => Promise<boolean>;
}

interface TodayItem {
  habit: GoalHabit;
  /** Every running goal this one tick counts for (ADR-024: one row, many goals). */
  goals: Goal[];
  kind: ReturnType<typeof goalHabitDayKind>;
}

const PIN_LABEL = 'انتخاب به‌عنوان مأموریت امروز';
/** Shown while several goal steps are due and none is the day's mission yet. */
export const MISSION_PICK_HINT = 'چند گام سررسید است؛ یکی را با ستاره مأموریت امروز کن تا روز استاندارد، روز پیشرو شود.';

/** One line and «افزودن»; nothing else of the goal form belongs on the Battlefield (ADR-019, ADR-022). */
const QuickMission: React.FC<{ id: string; onAdd: (input: MissionDraft) => Promise<boolean> }> = ({ id, onAdd }) => {
  const [mission, setMission] = useState<MissionDraft>(emptyMission);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving || !mission.text.trim()) return;
    const issue = missionTextIssue(mission.text);
    if (issue) {
      setError(issue);
      document.getElementById(id)?.focus();
      return;
    }
    setIsSaving(true);
    try {
      if (await onAdd({ ...mission, text: mission.text.trim() })) setMission(emptyMission());
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit}>
        <MissionField
          id={id}
          label="مأموریت امروز"
          value={mission}
          onChange={(next) => {
            setMission(next);
            setError(null);
          }}
          error={error}
          disabled={isSaving}
          action={
            <Button variant="secondary" type="submit" disabled={isSaving || !mission.text.trim()}>
              افزودن
            </Button>
          }
        />
      </form>
    </Card>
  );
};

/**
 * «گام‌های هدف امروز» (PRD 2.2): the Battlefield's second block. One card, one row per due goal
 * habit (ADR-039 «فهرست درون یک کارت»). The day's mission sits first, one surface step up, with
 * the amber «مأموریت امروز» badge. Tap = done / undo; star = pick as mission; «⋯» = «نشد» /
 * «ثبت‌نشده» / pick as mission. Without any due step: one calm line and, for
 * today, the one-line field that writes a step.
 */
export const GoalsTodayBlock: React.FC<GoalsTodayBlockProps> = ({
  goals,
  habits,
  checkins,
  links = [],
  selectedDate,
  today,
  isLocked = false,
  onToggleDone,
  onMarkMissed,
  onClearMissed,
  onOpenGoals,
  missionHabitId = null,
  onPinMission,
  dayIsStandard = false,
  idPrefix = 'battlefield-goals-today',
  title = 'گام‌های هدف امروز',
  hideWhenEmpty = false,
  onQuickAddMission,
}) => {
  const items = useMemo(() => {
    const out: TodayItem[] = [];
    for (const habit of habits) {
      // One Base: the single due rule (active link + goal range + link period + weekday).
      // A past day keeps the steps it counted, the same list its mission is read from (dayFocus.ts).
      const dueGoals =
        selectedDate < today
          ? goalsCountingHabitOn(habit, links, goals, selectedDate)
          : dueGoalsForHabitOn(habit, links, goals, selectedDate);
      if (dueGoals.length === 0) continue;
      const kind = goalHabitDayKind(habit, selectedDate, checkins, today, habit.id);
      if (kind === 'off' || kind === 'future') continue;
      out.push({
        habit,
        goals: [...dueGoals].sort((a, b) => a.title.localeCompare(b.title, 'fa')),
        kind,
      });
    }
    out.sort(
      (a, b) =>
        Number(b.habit.id === missionHabitId) - Number(a.habit.id === missionHabitId) ||
        a.goals[0].title.localeCompare(b.goals[0].title, 'fa') ||
        a.habit.title.localeCompare(b.habit.title, 'fa')
    );
    return out;
  }, [goals, habits, links, checkins, selectedDate, today, missionHabitId]);

  if (items.length === 0) {
    if (hideWhenEmpty) return null;
    const hasActiveGoal = goals.some((g) => g.status === 'active');
    const canQuickAdd = Boolean(onQuickAddMission) && !isLocked && selectedDate === today;
    const line = (
      <p id="battlefield-goals-today" className="text-sm text-role-secondary leading-relaxed text-start" dir="rtl">
        {hasActiveGoal
          ? 'برای این روز گامی از اهداف فعال برنامه‌ریزی نشده. '
          : canQuickAdd
            ? 'امروز هنوز مأموریتی ندارد. '
            : 'برای فعال شدن مأموریت امروز، '}
        {onOpenGoals ? (
          <ButtonLink
            variant="link"
            href="/goals"
            id="battlefield-goals-today-open"
            onClick={(event) => {
              event.preventDefault();
              onOpenGoals();
            }}
          >
            {hasActiveGoal || canQuickAdd ? 'همهٔ اهداف' : 'یک هدف برای این فصل تعریف کن.'}
          </ButtonLink>
        ) : null}
      </p>
    );
    if (!canQuickAdd || !onQuickAddMission) return line;
    return (
      <div className="space-y-3" dir="rtl">
        {line}
        <QuickMission id={`${idPrefix}-mission-input`} onAdd={onQuickAddMission} />
      </div>
    );
  }

  const doneCount = items.filter((item) => item.kind === 'done').length;
  // Picking matters only when there is a choice; one due habit is the mission by itself.
  const canPin = Boolean(onPinMission) && !isLocked && items.length > 1;
  // Gemini audit item 9: with a choice and no pick yet there is no mission, so «روز پیشرو» is out
  // of reach until one is starred. One calm line says how; it leaves once a habit is picked.
  const showPickHint = canPin && !missionHabitId;

  return (
    <section id={idPrefix} aria-labelledby={`${idPrefix}-heading`} dir="rtl">
      <SectionHeader
        id={`${idPrefix}-heading`}
        icon={<Target aria-hidden="true" />}
        title={title}
        trailing={
          <>
            <span id={`${idPrefix}-count`}>
              {toPersianDigits(doneCount)} از {toPersianDigits(items.length)}
            </span>
            {onOpenGoals ? (
              <Button variant="ghost" id="battlefield-goals-today-open" onClick={onOpenGoals}>
                همهٔ اهداف
              </Button>
            ) : null}
          </>
        }
      />
      {showPickHint ? (
        <p id={`${idPrefix}-pick-hint`} className="ds-section-hint text-sm text-role-secondary leading-relaxed text-start">
          {MISSION_PICK_HINT}
        </p>
      ) : null}
      <Card>
        <List>
          {items.map(({ habit, goals: habitGoals, kind }) => {
            const isDone = kind === 'done';
            const isMissed = kind === 'missed';
            const isMission = habit.id === missionHabitId;
            const menu: OverflowMenuItem[] = [];
            if (!isLocked) {
              if (isMissed) {
                if (onClearMissed) {
                  menu.push({
                    id: 'clear-missed',
                    label: 'ثبت‌نشده',
                    ariaLabel: 'برگرداندن به ثبت‌نشده',
                    testId: 'goal-today-clear-missed',
                    onSelect: () => {
                      onClearMissed(habit, selectedDate);
                      haptics.uncheckTap();
                    },
                  });
                }
              } else if (kind === 'unlogged') {
                menu.push({
                  id: 'mark-missed',
                  label: 'نشد',
                  ariaLabel: 'ثبت «نشد» برای این روز',
                  testId: 'goal-today-mark-missed',
                  onSelect: () => {
                    onMarkMissed(habit, selectedDate);
                    haptics.uncheckTap();
                  },
                });
              }
              if (canPin && !isMission) {
                menu.push({ id: 'pin', label: PIN_LABEL, testId: 'goal-today-pin', onSelect: () => onPinMission?.(habit) });
              }
            }
            // A mission written as one line names its goal and its step alike: say it once.
            const meta = [
              ...habitGoals.map((g) => g.title).filter((goalTitle) => goalTitle !== habit.title),
              ...(isMissed ? ['نشد'] : []),
            ].join('، ');
            return (
              <ListRow key={habit.id} featured={isMission} data-testid="goal-today-row">
                <RowButton
                  layout="item"
                  disabled={isLocked}
                  aria-pressed={isDone}
                  onClick={() => {
                    if (isLocked) {
                      soundFX.playWarning();
                      return;
                    }
                    const becomingDone = !isDone;
                    onToggleDone(habit, selectedDate);
                    if (becomingDone && isMission && dayIsStandard) {
                      soundFX.playMastery();
                      haptics.masterySuccess();
                    } else if (becomingDone) {
                      soundFX.playCheck();
                      haptics.lightTap();
                    } else {
                      haptics.uncheckTap();
                    }
                  }}
                >
                  <StatusMark state={isDone ? 'done' : isMissed ? 'missed' : 'open'} />
                  <span className="ds-row-item__text">
                    <span className="ds-row-item__heading">
                      <span className="ds-row-item__title">{habit.title}</span>
                      {isMission ? (
                        <Badge intent="reward" data-testid="goal-today-mission-badge">
                          <Star aria-hidden="true" />
                          مأموریت امروز
                        </Badge>
                      ) : null}
                    </span>
                    {meta ? (
                      <span className="ds-row-item__meta" data-testid="goal-today-chips">{meta}</span>
                    ) : null}
                    {habit.doneDefinition ? (
                      <span className="ds-row-item__meta">{habit.doneDefinition}</span>
                    ) : null}
                  </span>
                </RowButton>
                {canPin && !isMission ? (
                  <Button
                    variant="icon"
                    aria-label={`${PIN_LABEL}: ${habit.title}`}
                    title={PIN_LABEL}
                    data-testid="goal-today-pin-star"
                    onClick={() => onPinMission?.(habit)}
                  >
                    <Star aria-hidden="true" />
                  </Button>
                ) : null}
                {menu.length > 0 ? (
                  <div data-testid="goal-today-menu">
                    <OverflowMenu label={`گزینه‌های ${habit.title}`} items={menu} />
                  </div>
                ) : null}
              </ListRow>
            );
          })}
        </List>
      </Card>
    </section>
  );
};
