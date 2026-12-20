import React from 'react';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'onClick'> {
  as?: 'div' | 'aside' | 'article' | 'li' | 'section';
  /** A flush card contains rows/table cells that already own their insets. */
  flush?: boolean;
  nested?: boolean;
  layout?: 'metric' | 'copy' | 'placeholder';
}

/** Non-interactive surface. Use CardButton for an action, not a div with a click handler. */
export const Card: React.FC<CardProps> = ({
  as: Element = 'div',
  flush = false,
  nested = false,
  layout,
  className = '',
  ...rest
}) => (
  <Element
    className={['ds-card', flush && 'ds-card-flush', nested && 'ds-card-nested', layout && `ds-card-${layout}`, className].filter(Boolean).join(' ')}
    {...rest}
  />
);
