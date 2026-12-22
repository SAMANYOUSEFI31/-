import React, { useEffect, useId, useRef, useState } from 'react';
import { RETURN_MOVE_MAX_CHARS } from '../../../shared/engine/returnMove';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { Button, Card, Tag, TextField } from '../../design-system';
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
}

/**
 * Detachable UX: shown after an incomplete standard day. Not required for core loop.
 * Emits return_next_move_* decision events (ids/enums only — never custom free text).
 */
export const NextMoveCard: React.FC<NextMoveCardProps> = ({ onAccept, onDismiss, embedded = false }) => {
  const [contextId, setContextId] = useState<MissContextId>('unknown');
  const shownEmittedRef = useRef(false);
  const suggestion = getNextMoveByContext(contextId);
  const [customMove, setCustomMove] = useState('');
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
