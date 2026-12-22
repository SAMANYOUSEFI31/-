import React from 'react';
import { Footprints, Undo2 } from 'lucide-react';
import type { DailyLog } from '../../../shared/types';
import { RETURN_MOVE_CLEARED } from '../../../shared/engine/returnMove';
import { trackProductEvent } from '../../shared/analytics';
import { OverflowMenu } from '../../shared/components/overlay/OverflowMenu';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { useUndoNotice } from '../goals/UndoNotice';

import { Button, CheckTile, SectionHeader } from '../../design-system';

type MoveFields = Pick<DailyLog, 'returnMove' | 'returnMoveDone'>;

export interface ReturnMoveTileProps {
  log: MoveFields;
  /** Only today can be ticked or cleared; an earlier day shows what was there. */
  readOnly: boolean;
  onChange: (fields: MoveFields) => void;
}

/**
 * «حرکت بازگشت» (ADR-042 §1): the move the user accepted for this one day, as the same check tile
 * the pillars use. It is not a fact of the day, so it never moves the hero or the sun and has only
 * the plain check sound. Removing it is reversible: Undo in place instead of a question.
 */
export function ReturnMoveTile({ log, readOnly, onChange }: ReturnMoveTileProps) {
  const removal = useUndoNotice();
  const move = log.returnMove?.trim();
  const done = Boolean(log.returnMoveDone);
  if (!move && !removal.notice) return null;

  const toggle = () => {
    onChange({ returnMove: move, returnMoveDone: !done });
    if (done) {
      haptics.uncheckTap();
      return;
    }
    soundFX.playCheck();
    haptics.lightTap();
    trackProductEvent({ name: 'return_next_move_done', props: {} });
  };

  const remove = () => {
    onChange({ returnMove: RETURN_MOVE_CLEARED, returnMoveDone: null });
    haptics.uncheckTap();
    removal.show('حرکت برداشته شد.', () => onChange({ returnMove: move, returnMoveDone: done }));
  };

  return (
    <section id="battlefield-return-move-section" aria-labelledby="battlefield-return-move-heading">
      <SectionHeader
        id="battlefield-return-move-heading"
        level={3}
        icon={<Footprints aria-hidden="true" />}
        title="حرکت بازگشت"
        trailing={
          move && !readOnly ? (
            <OverflowMenu
              label="گزینه‌های حرکت بازگشت"
              triggerTestId="return-move-menu"
              items={[{ id: 'remove', label: 'برداشتن حرکت', testId: 'return-move-remove', onSelect: remove }]}
            />
          ) : null
        }
      />
      {move ? (
        <CheckTile
          id="battlefield-return-move-tile"
          icon={<Footprints />}
          label={move}
          checked={done}
          readOnly={readOnly}
          onClick={toggle}
        />
      ) : (
        <div role="status" className="flex items-center justify-between gap-2">
          <span className="text-sm text-role-secondary leading-relaxed text-start">{removal.notice?.message}</span>
          <Button
            variant="ghost"
            onClick={() => {
              removal.notice?.undo();
              removal.clear();
            }}
          >
            <Undo2 aria-hidden="true" />
            بازگردانی
          </Button>
        </div>
      )}
    </section>
  );
}
