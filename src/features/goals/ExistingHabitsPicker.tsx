import React from 'react';
import { Check, Home } from 'lucide-react';
import type { Goal, GoalHabit, HabitKey } from '../../types';
import type { GoalHabitLinkLike } from '../../engine/goalsEngine';
import { FOUNDATION_HABITS } from '../../engine/bushidoCalculations';
import { activeGoalsOfHabit } from './goalLinksModel';

export interface ExistingHabitsPickerProps {
  /** Candidate habits (already filtered: not archived, not attached to this goal). */
  habits: GoalHabit[];
  /** Pillars that may still be linked (not attached to this goal). */
  pillarKeys: HabitKey[];
  goals: Goal[];
  links: GoalHabitLinkLike[];
  selectedHabitIds?: string[];
  selectedPillarKeys?: HabitKey[];
  onToggleHabit: (habitId: string) => void;
  onTogglePillar: (pillarKey: HabitKey) => void;
  idPrefix: string;
}

/**
 * «عادت‌های فعلی من» (ADR-024): pick an existing behaviour instead of making a copy.
 * Picking = a link. Home pillars are read only: the goal counts the home tick, never writes it.
 */
export const ExistingHabitsPicker: React.FC<ExistingHabitsPickerProps> = ({
  habits,
  pillarKeys,
  goals,
  links,
  selectedHabitIds = [],
  selectedPillarKeys = [],
  onToggleHabit,
  onTogglePillar,
  idPrefix,
}) => {
  const pillars = FOUNDATION_HABITS.filter((p) => pillarKeys.includes(p.key));
  if (habits.length === 0 && pillars.length === 0) return null;
  const headingId = `${idPrefix}-heading`;

  return (
    <section className="space-y-2" aria-labelledby={headingId} data-testid={`${idPrefix}-existing-habits`}>
      <div className="px-1 space-y-0.5">
        <h4 id={headingId} className="text-xs font-bold text-role-primary">
          عادت‌های فعلی من
        </h4>
        <p className="text-micro text-zinc-300 leading-relaxed text-start">
          یک رفتار، یک تیک در روز؛ هر هدفی که به آن وصل است همان تیک را می‌شمارد.
        </p>
      </div>
      <ul className="space-y-1.5">
        {habits.map((h) => {
          const selected = selectedHabitIds.includes(h.id);
          const others = activeGoalsOfHabit(h.id, links, goals);
          return (
            <li key={h.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onToggleHabit(h.id)}
                className="w-full min-h-[44px] surface-z2 border-standard radius-component p-2.5 flex items-center justify-between gap-2 text-start focus-ring-tactical cursor-pointer"
              >
                <span className="min-w-0 space-y-0.5">
                  <span className="block text-xs font-bold text-role-primary">{h.title}</span>
                  {others.length > 0 ? (
                    <span className="block text-micro text-role-muted leading-relaxed">
                      الان در: {others.map((g) => g.title).join('، ')}
                    </span>
                  ) : (
                    <span className="block text-micro text-role-muted">بدون هدف فعال</span>
                  )}
                </span>
                <span
                  className={`entity-stamp-target w-6 h-6 shrink-0 ${selected ? 'is-checked-standard' : 'text-transparent'}`}
                  aria-hidden="true"
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
              </button>
            </li>
          );
        })}
        {pillars.map((p) => {
          const selected = selectedPillarKeys.includes(p.key);
          return (
            <li key={p.key}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onTogglePillar(p.key)}
                className="w-full min-h-[44px] surface-z2 border-standard radius-component p-2.5 flex items-center justify-between gap-2 text-start focus-ring-tactical cursor-pointer"
              >
                <span className="min-w-0 space-y-0.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-role-primary leading-none">
                    <Home className="w-3.5 h-3.5 text-zinc-300 shrink-0" aria-hidden="true" />
                    {p.titleFa}
                  </span>
                  <span className="block text-micro text-role-muted leading-relaxed">
                    پایهٔ خانه · تیکش در خانه زده می‌شود و امتیاز خانه تغییری نمی‌کند
                  </span>
                </span>
                <span
                  className={`entity-stamp-target w-6 h-6 shrink-0 ${selected ? 'is-checked-standard' : 'text-transparent'}`}
                  aria-hidden="true"
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
