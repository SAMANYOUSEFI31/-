import React from 'react';

export interface AlertProps {
  /** warning is deprecated in DS v6 (ADR-033): blocking → danger, FYI → info. */
  intent?: 'info' | 'success' | 'danger';
  title?: React.ReactNode;
  children?: React.ReactNode;
  onClose?: () => void;
}

export const Alert: React.FC<AlertProps> = ({ intent = 'info', title, children, onClose }) => (
  <div className={`bsh-alert bsh-alert--${intent}`} role="status">
    <div className="bsh-alert__content">
      {title ? <div className="bsh-alert__title title">{title}</div> : null}
      {children ? <div className="bsh-alert__text body-sm">{children}</div> : null}
    </div>
    {onClose ? (
      <button type="button" className="bsh-alert__close bsh-iconbtn bsh-btn--ghost bsh-iconbtn--sm" aria-label="بستن" onClick={onClose}>
        ×
      </button>
    ) : null}
  </div>
);
