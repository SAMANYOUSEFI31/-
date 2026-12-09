import React from 'react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
}

const sizeMap = { sm: '16px', md: '24px', lg: '32px', xl: '48px' };

export const Spinner: React.FC<SpinnerProps> = ({ size = 'md', label = 'در حال بارگذاری' }) => (
  <span
    className="bsh-spinner bsh-spin"
    role="status"
    aria-label={label}
    style={{
      display: 'inline-block',
      inlineSize: sizeMap[size],
      blockSize: sizeMap[size],
      border: '2px solid var(--border-bold)',
      borderInlineEndColor: 'var(--border-brand)',
      borderRadius: 'var(--radius-pill)',
    }}
  />
);
