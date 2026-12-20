import React from 'react';

export interface BadgeProps {
  /** warning is deprecated in DS v6 (ADR-033). */
  intent?: 'neutral' | 'brand' | 'danger' | 'success' | 'info' | 'reward';
  emphasis?: 'subtle' | 'bold';
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  intent = 'neutral',
  emphasis = 'subtle',
  children,
  className = '',
}) => (
  <span className={`bsh-badge bsh-badge--${intent} bsh-badge--${emphasis} label-sm ${className}`.trim()}>
    {children}
  </span>
);
