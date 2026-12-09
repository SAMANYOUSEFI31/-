import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'md' | 'lg' | 'xl';
  interactive?: boolean;
  selected?: boolean;
}

export const Card: React.FC<CardProps> = ({
  padding = 'lg',
  interactive = false,
  selected = false,
  className = '',
  children,
  onClick,
  ...rest
}) => {
  const isInteractive = interactive || typeof onClick === 'function';
  const classes = [
    'bsh-card',
    `bsh-card--pad-${padding}`,
    isInteractive ? 'bsh-card--interactive' : '',
    selected ? 'is-selected' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        isInteractive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.(e as unknown as React.MouseEvent<HTMLDivElement>);
              }
            }
          : undefined
      }
      {...rest}
    >
      {children}
    </div>
  );
};
