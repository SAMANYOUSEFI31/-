import React from 'react';
import { Sparkles, Swords } from 'lucide-react';

import { Button, EmptyState } from '../../design-system';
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
  /** Ready content under the actions (ADR-042 §5); this screen does not know what it says. */
  seasonGapNotice?: React.ReactNode;
}

/** «No active cycle» — never a dead end (brief M4 §5): always one «شروع فصل» action. */
export const CompactEmptyCycleState: React.FC<CompactEmptyCycleStateProps> = ({
  title = 'هنوز فصلی نیست',
  description,
  buttonText = 'شروع فصل',
  onOpenCreateCycle,
  secondaryAction,
  seasonGapNotice,
}) => {
  return (
    <div
      id="compact-empty-cycle-state"
      className="max-w-md mx-auto py-12 sm:py-16 px-4 animate-in fade-in duration-200"
      dir="rtl"
    >
      <EmptyState
        id="compact-empty-cycle-card"
        icon={<Swords />}
        title={title}
        description={description}
        action={
          <>
            <div id="compact-empty-cycle-actions" className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
              <Button variant="primary"
                id="compact-empty-cycle-create-btn"
                type="button"
                onClick={onOpenCreateCycle}
                className="w-full sm:w-auto"
              >
                <Sparkles className="w-4 h-4" />
                <span>{buttonText}</span>
              </Button>
              {secondaryAction && (
                <Button variant="secondary"
                  id="compact-empty-cycle-secondary-btn"
                  type="button"
                  onClick={secondaryAction.onClick}
                  className="w-full sm:w-auto"
                >
                  <span>{secondaryAction.label}</span>
                </Button>
              )}
            </div>
            {seasonGapNotice ? <div className="pt-4">{seasonGapNotice}</div> : null}
          </>
        }
      />
    </div>
  );
};

export default CompactEmptyCycleState;
