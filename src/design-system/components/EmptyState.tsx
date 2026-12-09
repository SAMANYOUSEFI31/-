import React from 'react';

export interface EmptyStateProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, action }) => (
  <div className="bsh-empty" style={{ textAlign: 'center', paddingBlock: 'var(--stack-2xl)', paddingInline: 'var(--inset-lg)' }}>
    <div className="heading-sm" style={{ marginBlockEnd: 'var(--stack-sm)' }}>{title}</div>
    {description ? <p className="body-md" style={{ color: 'var(--text-subtle)', marginBlockEnd: 'var(--stack-lg)' }}>{description}</p> : null}
    {action}
  </div>
);
