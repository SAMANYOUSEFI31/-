import React, { useState } from 'react';
import { Button, Card, Tag } from '../../design-system';
import { NEXT_MOVE_PLAYBOOK, MissContextId, getNextMoveByContext } from './nextMovePlaybook';

export interface NextMoveCardProps {
  onAccept?: (move: string, contextId: MissContextId) => void;
  onDismiss?: () => void;
}

/**
 * Detachable UX: shown after an incomplete standard day. Not required for core loop.
 */
export const NextMoveCard: React.FC<NextMoveCardProps> = ({ onAccept, onDismiss }) => {
  const [contextId, setContextId] = useState<MissContextId>('unknown');
  const [custom, setCustom] = useState('');
  const suggestion = getNextMoveByContext(contextId);
  const finalMove = custom.trim() || suggestion.nextMoveFa;

  return (
    <Card padding="lg" className="space-y-4" style={{ marginBlockStart: 'var(--stack-md)' }}>
      <div>
        <h3 className="heading-xs" style={{ color: 'var(--text-default)' }}>حرکت بعدی</h3>
        <p className="body-sm" style={{ color: 'var(--text-subtle)', marginBlockStart: 'var(--stack-xs)' }}>
          اگر امروز استاندارد کامل نشد، یک حرکت کوتاه انتخاب کن — بدون سخنرانی.
        </p>
      </div>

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
          onClick={() => onAccept?.(finalMove, contextId)}
        >
          قبول حرکت بعدی
        </Button>
        <Button variant="ghost" onClick={onDismiss}>
          رد کردن
        </Button>
      </div>
    </Card>
  );
};
