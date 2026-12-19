import React from 'react';
import { Check, Sun, Dumbbell, BookOpen, PenTool, Briefcase } from 'lucide-react';
import { HabitDef, HabitKey } from '../../../../shared/types';

const HABIT_ICONS: Record<HabitKey, React.ReactNode> = {
  wakeUp: <Sun className="w-5 h-5" />,
  workout: <Dumbbell className="w-5 h-5" />,
  study: <BookOpen className="w-5 h-5" />,
  journal: <PenTool className="w-5 h-5" />,
  hardTask: <Briefcase className="w-5 h-5" />
};

export interface BattlefieldHabitCardProps {
  habit: HabitDef;
  isChecked: boolean;
  isLocked: boolean;
  /** Locked only because this is the sample (ADR-027 §2): read-only, but shown at full legibility. */
  isReadOnlyPreview?: boolean;
  onToggle: () => void;
}

/** Level-3 interactive habit card for one foundation pillar. */
export function BattlefieldHabitCard({
  habit,
  isChecked,
  isLocked,
  isReadOnlyPreview = false,
  onToggle
}: BattlefieldHabitCardProps) {
  return (
    <button
      id={`battlefield-habit-card-${habit.key}`}
      type="button"
      disabled={isLocked}
      aria-pressed={isChecked}
      onClick={onToggle}
      className={`entity-card-habit w-full min-h-11 p-3 sm:p-4 text-start flex items-center justify-between gap-3 group focus-ring-tactical ${
        isChecked ? 'is-checked-standard text-role-primary' : 'text-role-secondary'
      } ${isLocked ? (isReadOnlyPreview ? 'is-readonly' : 'is-locked') : ''}`}
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <div
          className={`w-9 h-9 sm:w-10 sm:h-10 radius-control flex items-center justify-center shrink-0 transition-colors ${
            isChecked
              ? 'surface-z2 text-success border border-success-subtle'
              : 'surface-z2 text-role-muted group-hover:text-role-primary border-standard'
          }`}
        >
          {HABIT_ICONS[habit.key]}
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="font-bold text-sm text-role-primary flex items-center gap-2 leading-snug">
            <span className="truncate">{habit.titleFa}</span>
          </div>
          <p className="text-xs text-role-secondary leading-relaxed text-start">{habit.subtitleFa}</p>
        </div>
      </div>

      <div
        className={`entity-stamp-target w-6 h-6 sm:w-7 sm:h-7 ${
          isChecked ? 'is-checked-standard' : 'text-transparent group-hover:border-hover'
        }`}
      >
        <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2.5} />
      </div>
    </button>
  );
}
