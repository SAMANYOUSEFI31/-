import React from 'react';
import { Check } from 'lucide-react';
import {
  GOAL_SOFT_CHECKS_FRAMING_FA,
  GOAL_SOFT_CHECKS_ORDERED,
  GOAL_SOFT_CHECKS_SECTION_LABEL_FA,
  type GoalSoftCheckId,
  type GoalSoftChecksState,
} from '../../config/goalSoftChecksCopy';

export interface GoalSoftChecksProps {
  value: GoalSoftChecksState;
  onChange: (next: GoalSoftChecksState) => void;
  idPrefix?: string;
}

/**
 * Three soft optional reflective checks for CreateGoalFlow.
 * Never gates submit; Goals management only — not Battlefield.
 */
export const GoalSoftChecks: React.FC<GoalSoftChecksProps> = ({
  value,
  onChange,
  idPrefix = 'goal-soft-check',
}) => {
  const toggle = (id: GoalSoftCheckId) => {
    onChange({ ...value, [id]: !value[id] });
  };

  return (
    <section
      className="space-y-3 surface-z2 radius-container p-3 border-standard"
      aria-labelledby={`${idPrefix}-heading`}
      dir="rtl"
    >
      <div className="space-y-1">
        <h4
          id={`${idPrefix}-heading`}
          className="text-xs font-bold text-role-primary block"
        >
          {GOAL_SOFT_CHECKS_SECTION_LABEL_FA}
        </h4>
        <p className="text-xs text-role-secondary leading-relaxed text-start">
          {GOAL_SOFT_CHECKS_FRAMING_FA}
        </p>
      </div>

      <ul className="space-y-2" role="list">
        {GOAL_SOFT_CHECKS_ORDERED.map((check) => {
          const active = value[check.id];
          const inputId = `${idPrefix}-${check.id}`;
          return (
            <li key={check.id}>
              <button
                type="button"
                id={inputId}
                role="checkbox"
                aria-checked={active}
                aria-describedby={`${inputId}-hint`}
                onClick={() => toggle(check.id)}
                className={`w-full min-h-11 px-3 py-3 radius-control text-start flex items-start gap-2 border transition-colors cursor-pointer focus-ring-tactical active:scale-[0.99] ${
                  active
                    ? 'surface-z1 border-standard text-role-primary'
                    : 'surface-z1 border-standard text-role-secondary'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 shrink-0 radius-control-sm border transition-colors inline-flex items-center justify-center ${
                    active
                      ? 'border-standard bg-neutral-bold text-canvas-root'
                      : 'border-standard surface-z3'
                  }`}
                  aria-hidden
                >
                  {active ? <Check className="w-2.5 h-2.5" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="text-xs font-bold leading-relaxed text-start block">
                    {check.questionFa}
                  </span>
                  <span
                    id={`${inputId}-hint`}
                    className="text-xs text-role-secondary leading-relaxed text-start block"
                  >
                    {check.hintFa}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
