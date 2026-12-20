import React from 'react';
import { Card } from './Card';

export interface EmptyStateProps {
  id?: string;
  embedded?: boolean;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ id, title, description, icon, action, children, embedded }) => {
  const Surface = embedded ? 'div' : Card;
  return (
    <Surface id={id} className="ds-empty">
      {icon ? <span className="ds-section-icon" aria-hidden="true">{icon}</span> : null}
      <div className="ds-empty-copy">
        <h2 className="ds-section-title">{title}</h2>
        {description ? <p>{description}</p> : null}
        {children}
      </div>
      {action}
    </Surface>
  );
};
