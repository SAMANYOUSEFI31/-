import React, { useMemo } from 'react';
import { ArrowLeft, Award, Check, Star, Target } from 'lucide-react';
import { Button, RowButton } from '../../../design-system';
import { InfoTip } from '../../../shared/components/feedback/InfoTip';
import { OverflowMenu, type OverflowMenuItem } from '../../../shared/components/overlay/OverflowMenu';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import type { PrototypeGoalStep } from './prototypeData';

export interface PrototypeGoalsTodayBlockProps {
  steps: PrototypeGoalStep[];
  effectiveMissionId: string | null;
  isLocked?: boolean;
  onToggleStepDone: (stepId: string) => void;
  onMarkStepMissed: (stepId: string) => void;
  onClearStepMissed: (stepId: string) => void;
  onSetMission: (stepId: string) => void;
  onOpenGoals?: () => void;
}

export const PrototypeGoalsTodayBlock: React.FC<PrototypeGoalsTodayBlockProps> = ({
  steps,
  effectiveMissionId,
  isLocked = false,
  onToggleStepDone,
  onMarkStepMissed,
  onClearStepMissed,
  onSetMission,
  onOpenGoals,
}) => {
  const orderedSteps = useMemo(() => {
    if (!effectiveMissionId) return steps;
    const pinned = steps.filter((s) => s.id === effectiveMissionId);
    const others = steps.filter((s) => s.id !== effectiveMissionId);
    return [...pinned, ...others];
  }, [steps, effectiveMissionId]);

  const canSwitchMission = steps.length > 1;

  return (
    <section
      id="prototype-goals-today-section"
      aria-labelledby="prototype-goals-today-heading"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-2 min-w-0">
          <Target className="w-4 h-4 text-role-secondary shrink-0" aria-hidden="true" />
          <h2
            id="prototype-goals-today-heading"
            className="font-bold text-sm text-role-primary leading-none"
          >
            گام‌های هدف امروز
          </h2>
          <InfoTip label="دربارهٔ مأموریت امروز">
            انجام گامِ نشانه‌گذاری‌شده به‌عنوان «مأموریت امروز» در کنار تکمیل ۴ پایه، روز را به «روز پیشرو» ارتقا می‌دهد.
          </InfoTip>
        </div>

        <div className="inline-flex items-center gap-2">
          {steps.length > 0 ? (
            <span className="text-xs text-role-muted font-mono font-semibold select-none pointer-events-none whitespace-nowrap">
              {toPersianDigits(steps.length)} گام
            </span>
          ) : null}
          {steps.length > 0 && onOpenGoals ? (
            <Button
              variant="ghost"
              type="button"
              onClick={onOpenGoals}
              className="min-h-11 px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
            >
              همهٔ اهداف
            </Button>
          ) : null}
        </div>
      </div>

      {orderedSteps.length === 0 ? (
        <div
          id="prototype-no-goal-invite"
          className="surface-z1 border-standard radius-container px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-raised"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 shrink-0 surface-z2 border-standard radius-control flex items-center justify-center text-role-muted">
              <Target className="w-4 h-4" aria-hidden="true" />
            </div>
            <p className="text-xs text-role-secondary leading-relaxed text-start">
              برای فعال شدن مأموریت امروز، یک هدف برای این فصل تعریف کن.
            </p>
          </div>

          <Button
            variant="secondary"
            id="prototype-define-goal-btn"
            type="button"
            onClick={onOpenGoals}
            className="min-h-11 px-4 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-ring-tactical"
          >
            <span className="leading-none">تعریف هدف</span>
            <ArrowLeft className="w-3.5 h-3.5 text-role-secondary shrink-0" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <div id="prototype-goals-today-list" className="flex flex-col gap-2 sm:gap-3 w-full">
          {orderedSteps.map((step) => {
            const isMission = step.id === effectiveMissionId;
            const isDone = step.status === 'done';
            const isMissed = step.status === 'missed';

            const menuItems: OverflowMenuItem[] = [];
            if (canSwitchMission && !isMission) {
              menuItems.push({
                id: 'set-mission',
                label: 'انتخاب به‌عنوان مأموریت امروز',
                ariaLabel: `انتخاب «${step.title}» به‌عنوان مأموریت امروز`,
                onSelect: () => onSetMission(step.id),
              });
            }
            if (isMissed) {
              menuItems.push({
                id: 'clear-missed',
                label: 'برگرداندن به ثبت‌نشده',
                ariaLabel: `برگرداندن «${step.title}» به وضعیت ثبت‌نشده`,
                onSelect: () => onClearStepMissed(step.id),
              });
            } else {
              menuItems.push({
                id: 'mark-missed',
                label: 'نشد',
                ariaLabel: `ثبت «نشد» برای «${step.title}»`,
                onSelect: () => onMarkStepMissed(step.id),
              });
            }

            const cardBorderClass = isMission
              ? 'border-reward-subtle'
              : isDone
                ? 'border-success-subtle'
                : 'border-standard';

            return (
              <div
                key={step.id}
                id={`prototype-goal-step-${step.id}`}
                data-mission={isMission ? 'true' : 'false'}
                className={`surface-z1 border ${cardBorderClass} radius-container shadow-raised flex items-center gap-1 transition-colors duration-150`}
              >
                <RowButton
                  type="button"
                  disabled={isLocked}
                  aria-pressed={isDone}
                  onClick={() => onToggleStepDone(step.id)}
                  className="flex-1 min-w-0 min-h-11 py-3 ps-3 pe-2 sm:py-4 sm:ps-4 sm:pe-3 text-start flex items-start sm:items-center gap-3 radius-container group focus-ring-tactical"
                >
                  <div
                    className={`entity-stamp-target w-7 h-7 mt-0.5 sm:mt-0 ${
                      isDone
                        ? isMission
                          ? 'is-checked-mastery bg-reward-subtle'
                          : 'is-checked-standard bg-success-subtle'
                        : isMission
                          ? 'border-reward-subtle text-transparent'
                          : 'text-transparent group-hover:border-hover'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="w-4 h-4" strokeWidth={2.5} />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-bold text-sm leading-snug ${
                          isMissed ? 'text-role-muted' : 'text-role-primary'
                        }`}
                      >
                        {step.title}
                      </span>

                      {isMission ? (
                        <span
                          id="prototype-today-mission-badge"
                          className="entity-status-badge bg-reward-subtle text-reward border border-reward-subtle inline-flex items-center gap-1"
                        >
                          <Award className="w-3.5 h-3.5 text-reward shrink-0" aria-hidden="true" />
                          <span className="leading-none">مأموریت امروز</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-role-secondary surface-z2 border-standard radius-control-sm px-2 py-0.5 whitespace-nowrap cursor-default select-none pointer-events-none">
                        {step.goalTitle}
                      </span>

                      {isMissed ? (
                        <span className="text-xs text-role-muted surface-z2 radius-control-sm px-2 py-0.5 font-semibold whitespace-nowrap">
                          وضعیت: نشد
                        </span>
                      ) : null}
                    </div>

                    {step.doneDefinition ? (
                      <p className="text-xs text-role-secondary leading-relaxed text-start">
                        {step.doneDefinition}
                      </p>
                    ) : null}
                  </div>
                </RowButton>

                {!isLocked ? (
                  <div className="flex items-center shrink-0 pe-1">
                    {canSwitchMission && !isMission ? (
                      <Button
                        variant="icon"
                        type="button"
                        onClick={() => onSetMission(step.id)}
                        className="w-10 h-10 hover:text-reward focus-ring-tactical"
                        aria-label={`انتخاب «${step.title}» به‌عنوان مأموریت امروز`}
                        title="انتخاب به‌عنوان مأموریت امروز"
                      >
                        <Star className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    ) : null}

                    <OverflowMenu
                      label={`منوی گام هدف ${step.title}`}
                      items={menuItems}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
