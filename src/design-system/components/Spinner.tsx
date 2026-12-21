import React from 'react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
}

export const Spinner: React.FC<SpinnerProps> = ({ size = 'md', label = 'در حال بارگذاری' }) => (
  <span
    className={`ds-spinner ds-spinner-${size} bsh-spin`}
    role="status"
    aria-label={label}
  />
);
