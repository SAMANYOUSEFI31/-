import React, { useEffect, useId, useRef, useState } from 'react';
import { hardDayMove, type HardDayStep } from '../../../shared/engine/hardDay';
import { RETURN_MOVE_MAX_CHARS } from '../../../shared/engine/returnMove';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { Button, Card, OptionButton, Tag, TextField } from '../../design-system';
import { trackProductEvent } from '../../shared/analytics';
import { NEXT_MOVE_PLAYBOOK, MissContextId, getNextMoveByContext } from './nextMovePlaybook';

export interface NextMoveCardProps {
  onAccept?: (move: string, contextId: MissContextId) => void;
  onDismiss?: () => void;
  /**
   * ADR-023 §2: the next move lives inside the missed-day card (one card at a time). Embedded =
   * no own card frame or heading; the host card's disclosure carries the title.
   */
  embedded?: boolean;
  /** ADR-052 §1: the user's own «روز سخت» of today's step; a tap puts it in the move field. */
  hardDay?: HardDayStep | null;
}

/**
 * Detachable UX: shown after an incomplete standard day. Not required for core loop.
 * Emits return_next_move_* decision events (ids/enums only — never custom free text).
 */
export const NextMoveCard: React.FC<NextMoveCardProps> = ({ onAccept, onDismiss, embedded = false, hardDay = null }) => {
  const [contextId, setContextId] = useState<MissContextId>('unknown');
  const shownEmittedRef = useRef(false);
  const suggestion = getNextMoveByContext(contextId);
  const [customMove, setCustomMove] = useState('');
  const hardMove = hardDay ? hardDayMove(hardDay) : null;
  const isHardMovePicked = hardMove !== null && customMove === hardMove;
  // What was typed before the offer was picked comes back when the pick is undone.
  const typedBeforePick = useRef('');
  const toggleHardMove = () => {
    if (hardMove === null) return;
    if (!isHardMovePicked) typedBeforePick.current = customMove;
    setCustomMove(isHardMovePicked ? typedBeforePick.current : hardMove);
  };
  const fieldId = useId();
  const typedMove = customMove.trim();
  const usedCustom = typedMove.length > 0;
  const finalMove = typedMove || suggestion.nextMoveFa;
  // Longer text is shown and counted, never cut (ADR-042 §4).
  const isTooLong = typedMove.length > RETURN_MOVE_MAX_CHARS;

  useEffect(() => {
    if (shownEmittedRef.current) return;
    shownEmittedRef.current = true;
    trackProductEvent({
      name: 'return_next_move_shown',
      props: { contextId: 'unknown' },
    });
  }, []);

  const handleAccept = () => {
    if (isTooLong) return;
    trackProductEvent({
      name: usedCustom ? 'return_next_move_custom' : 'return_next_move_accepted',
      props: { contextId },
    });
    onAccept?.(finalMove, contextId);
  };

  const handleDismiss = () => {
    trackProductEvent({
      name: 'return_next_move_dismissed',
      props: { contextId },
    });
    onDismiss?.();
  };

  const body = (
    <>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--inline-sm)' }}>
        {NEXT_MOVE_PLAYBOOK.map((item) => (
          <Tag key={item.id} selected={contextId === item.id} onToggle={() => setContextId(item.id)}>
            {item.labelFa}
          </Tag>
        ))}
      </div>

      <p className="body-md" style={{ color: 'var(--text-default)' }}>{suggestion.nextMoveFa}</p>

      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="text-sm text-role-secondary text-start">
          یا حرکت خودت (اختیاری)
        </label>
        <TextField
          id={fieldId}
          type="text"
          value={customMove}
          onChange={(e) => setCustomMove(e.target.value)}
          aria-invalid={isTooLong || undefined}
          aria-describedby={isTooLong ? `${fieldId}-limit` : undefined}
          autoComplete="off"
          style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
        />
        {hardDay ? (
          <OptionButton
            layout="tile"
            aria-pressed={isHardMovePicked}
            onClick={toggleHardMove}
            className="w-full mt-1"
            data-testid="next-move-hard-day"
          >
            <span className="min-w-0 text-start">
              <span className="block text-sm text-role-primary leading-relaxed break-words">روز سخت: {hardDay.minimum}</span>
              <span className="block text-xs text-role-muted leading-relaxed break-words">{hardDay.title}</span>
            </span>
          </OptionButton>
        ) : null}
        {isTooLong ? (
          <p id={`${fieldId}-limit`} role="status" className="text-xs text-danger leading-relaxed text-start">
            {toPersianDigits(typedMove.length)} از {toPersianDigits(RETURN_MOVE_MAX_CHARS)} نویسه؛ کمی کوتاه‌ترش کن.
          </p>
        ) : null}
      </div>

      <div style={{ display: 'flex', gap: 'var(--inline-sm)', flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          onClick={handleAccept}
          disabled={isTooLong}
        >
          قبول حرکت بعدی
        </Button>
        <Button variant="ghost" onClick={handleDismiss}>
          رد کردن
        </Button>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-4" data-testid="next-move-embedded">
        {body}
      </div>
    );
  }

  return (
    <Card className="space-y-4 mt-4">
      <div>
        <h3 className="heading-xs" style={{ color: 'var(--text-default)' }}>حرکت بعدی</h3>
        <p className="body-sm" style={{ color: 'var(--text-subtle)', marginBlockStart: 'var(--stack-xs)' }}>
          یک روز گذشته کامل نماند؛ برای امروز یک حرکت کوتاه انتخاب کن — بدون سخنرانی.
        </p>
      </div>
      {body}
    </Card>
  );
};
