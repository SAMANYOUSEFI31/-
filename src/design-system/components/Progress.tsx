import React from 'react';
import { toPersianDigits } from '../../shared/utils/numberUtils';

export interface ProgressProps {
  value?: number;
  max?: number;
  label?: string;
  intent?: 'brand' | 'success' | 'warning' | 'neutral';
  showValue?: boolean;
  indeterminate?: boolean;
}

export const Progress: React.FC<ProgressProps> = ({
  value = 0,
  max = 100,
  label,
  intent = 'brand',
  showValue = false,
  indeterminate = false,
}) => {
  const safeMax = max > 0 ? max : 100;
  const pct = indeterminate ? 40 : Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  return (
    <div className="bsh-progress" role="progressbar" aria-valuemin={0} aria-valuemax={safeMax} aria-valuenow={indeterminate ? undefined : value} aria-label={label}>
      {label || showValue ? (
        <div className="bsh-progress__meta caption" style={{ display: 'flex', justifyContent: 'space-between', marginBlockEnd: 'var(--stack-xs)' }}>
          <span>{label}</span>
          {showValue && !indeterminate ? <span className="numeric-md" style={{ fontSize: 'var(--font-size-14)' }}>{toPersianDigits(pct)}٪</span> : null}
        </div>
      ) : null}
      <div className={`bsh-progress__track bsh-progress--${intent}`} style={{ background: 'var(--bg-neutral-subtle)', borderRadius: 'var(--radius-pill)', overflow: 'hidden', blockSize: 'var(--space-2)' }}>
        <div
          className="bsh-progress__bar"
          style={{
            inlineSize: `${pct}%`,
            blockSize: '100%',
            background: intent === 'success' ? 'var(--bg-success-bold)' : intent === 'warning' ? 'var(--bg-warning-bold)' : intent === 'neutral' ? 'var(--bg-neutral-bold)' : 'var(--bg-brand-bold)',
            borderRadius: 'var(--radius-pill)',
            transition: 'inline-size var(--duration-normal) var(--ease-move)',
          }}
        />
      </div>
    </div>
  );
};
