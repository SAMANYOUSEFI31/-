import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Tag } from '../../design-system';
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
  const [custom, setCustom] = useState('');
  const shownEmittedRef = useRef(false);
  const suggestion = getNextMoveByContext(contextId);
  const finalMove = custom.trim() || suggestion.nextMoveFa;
  const usedCustom = Boolean(custom.trim());

  useEffect(() => {
    if (shownEmittedRef.current) return;
    shownEmittedRef.current = true;
    trackProductEvent({
      name: 'return_next_move_shown',
      props: { contextId: 'unknown' },
    });
  }, []);

  const handleAccept = () => {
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

      <label className="body-sm" style={{ display: 'block', color: 'var(--text-subtle)' }}>
        مسیر خودت (اختیاری)
        <textarea
          className="body-md"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          rows={2}
          placeholder="اگر مسیر دیگری داری بنویس…"
          style={{
            display: 'block',
            width: '100%',
            marginBlockStart: 'var(--stack-xs)',
            padding: 'var(--inset-md)',
            borderRadius: 'var(--radius-control)',
            border: 'var(--border-width-thin) solid var(--border-input)',
            background: 'var(--bg-input)',
            color: 'var(--text-default)',
            resize: 'vertical',
          }}
        />
      </label>

      <div style={{ display: 'flex', gap: 'var(--inline-sm)', flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          onClick={handleAccept}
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
    <Card padding="lg" className="space-y-4" style={{ marginBlockStart: 'var(--stack-md)' }}>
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
