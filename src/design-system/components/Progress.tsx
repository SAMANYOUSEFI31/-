import React from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

export interface ProgressProps {
  value?: number;
  max?: number;
  label?: string;
  /** Accessible name when the visible title already sits elsewhere on the screen. */
  'aria-label'?: string;
  intent?: 'brand' | 'success' | 'reward' | 'neutral';
  showValue?: boolean;
  /** Split the track into equal steps (e.g. four pillars); dividers are decorative. */
  segments?: number;
  indeterminate?: boolean;
}

export const Progress: React.FC<ProgressProps> = ({
  value = 0,
  max = 100,
  label,
  'aria-label': accessibleLabel,
  intent = 'brand',
  showValue = false,
  segments,
  indeterminate = false,
}) => {
  const safeMax = max > 0 ? max : 100;
  const pct = indeterminate ? 40 : Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  return (
    <div className="bsh-progress" role="progressbar" aria-valuemin={0} aria-valuemax={safeMax} aria-valuenow={indeterminate ? undefined : value} aria-label={accessibleLabel ?? label}>
      {label || showValue ? (
        <div className="bsh-progress__meta caption" style={{ display: 'flex', justifyContent: 'space-between', marginBlockEnd: 'var(--stack-xs)' }}>
          <span>{label}</span>
          {showValue && !indeterminate ? <span className="numeric-md" style={{ fontSize: 'var(--font-size-14)' }}>{toPersianDigits(pct)}٪</span> : null}
        </div>
      ) : null}
      <div className={`bsh-progress__track bsh-progress--${intent}`} style={{ background: 'var(--bg-neutral-subtle)', borderRadius: 'var(--radius-pill)', overflow: 'hidden', blockSize: 'var(--space-2)', position: 'relative' }}>
        <div
          className="bsh-progress__bar"
          style={{
            inlineSize: `${pct}%`,
            blockSize: '100%',
            background: intent === 'success' ? 'var(--bg-success-bold)' : intent === 'reward' ? 'var(--bg-reward-bold)' : intent === 'neutral' ? 'var(--bg-neutral-bold)' : 'var(--bg-brand-bold)',
            borderRadius: 'var(--radius-pill)',
            transition: 'inline-size var(--duration-normal) var(--ease-move)',
          }}
        />
        {segments && segments > 1 ? (
          <div className="ds-progress-segments" aria-hidden="true">
            {Array.from({ length: segments - 1 }, (_, i) => <span key={i} />)}
          </div>
        ) : null}
      </div>
    </div>
  );
};
