import React from 'react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  intent?: 'neutral' | 'danger' | 'success' | 'info' | 'reward' | 'streak' | 'resolved';
  emphasis?: 'subtle' | 'bold';
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  intent = 'neutral',
  emphasis = 'subtle',
  children,
  className = '',
  ...rest
}) => (
  <span className={`bsh-badge bsh-badge--${intent} bsh-badge--${emphasis} ds-badge ${className}`.trim()} {...rest}>
    {children}
  </span>
);
