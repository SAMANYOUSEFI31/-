import React from 'react';
import { Sparkles, Swords } from 'lucide-react';

import { Button } from '../../design-system';
export interface CompactEmptyCycleStateProps {
  title?: string;
  /** Optional; the default empty state says nothing beyond its title and action. */
  description?: string;
  buttonText?: string;
  onOpenCreateCycle: () => void;
  onNavigateToHabitsGuide?: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

/** «No active cycle» — never a dead end (brief M4 §5): always one «شروع چرخه» action. */
export const CompactEmptyCycleState: React.FC<CompactEmptyCycleStateProps> = ({
  title = 'هنوز چرخه‌ای نیست',
  description,
  buttonText = 'شروع چرخه',
  onOpenCreateCycle,
  secondaryAction
}) => {
  return (
    <div
      id="compact-empty-cycle-state"
      className="max-w-md mx-auto py-12 sm:py-16 px-4 animate-in fade-in duration-200"
      dir="rtl"
    >
      <div
        id="compact-empty-cycle-card"
        className="surface-z1 border-standard radius-container p-6 sm:p-8 text-center space-y-4 shadow-raised"
      >
        <div
          id="compact-empty-cycle-icon-box"
          className="w-12 h-12 radius-control surface-z2 border-standard flex items-center justify-center text-role-primary mx-auto shadow-raised"
        >
          <Swords className="w-6 h-6" />
        </div>

        <div id="compact-empty-cycle-content" className="space-y-2">
          <h2
            id="compact-empty-cycle-heading"
            className="text-lg font-bold text-role-primary tracking-tight"
          >
            {title}
          </h2>
          {description ? (
            <p
              id="compact-empty-cycle-sentence"
              className="text-sm text-role-secondary leading-relaxed max-w-sm mx-auto"
            >
              {description}
            </p>
          ) : null}
        </div>

        <div id="compact-empty-cycle-actions" className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
          <Button variant="primary"
            id="compact-empty-cycle-create-btn"
            type="button"
            onClick={onOpenCreateCycle}
            className="w-full sm:w-auto font-bold text-sm px-6 py-3 radius-control shadow-raised whitespace-nowrap focus-ring-tactical inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{buttonText}</span>
          </Button>
          {secondaryAction && (
            <Button variant="secondary"
              id="compact-empty-cycle-secondary-btn"
              type="button"
              onClick={secondaryAction.onClick}
              className="w-full sm:w-auto text-xs font-bold px-4 py-3 radius-control inline-flex items-center justify-center gap-2 focus-ring-tactical cursor-pointer"
            >
              <span>{secondaryAction.label}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default CompactEmptyCycleState;
