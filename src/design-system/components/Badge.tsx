import React from 'react';

export interface BadgeProps {
  intent?: 'neutral' | 'brand' | 'danger' | 'warning' | 'success' | 'info';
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
