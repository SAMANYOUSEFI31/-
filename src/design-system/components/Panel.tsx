import React from 'react';

/**
 * Dialog and sheet anatomy (ADR-039 §1 «فرم و دیالوگ»): one header, one body, one action row,
 * in this order, in every dialog. Header: an optional neutral icon, the title (h2) and at most one
 * line of description. Actions: the one primary action first (the start edge), then the rest.
 * Geometry lives in patterns.css (`.ds-panel-*`); screens fill the slots only.
 */

function join(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export interface DialogHeaderProps {
  titleId: string;
  title: React.ReactNode;
  icon?: React.ReactNode;
  descriptionId?: string;
  description?: React.ReactNode;
  /** A decorative visual above the title (a signature moment, ADR-039 §8). */
  visual?: React.ReactNode;
  /** One control at the end edge (a close button). */
  trailing?: React.ReactNode;
}

export const DialogHeader: React.FC<DialogHeaderProps> = ({ titleId, title, icon, descriptionId, description, visual, trailing }) => (
  <div className={join('ds-panel-header ds-dialog-header', visual ? 'has-visual' : null)}>
    {visual ? <div className="ds-dialog-header__visual" aria-hidden="true">{visual}</div> : null}
    <div className="ds-dialog-header__row">
      {icon ? <span className="ds-dialog-header__icon" aria-hidden="true">{icon}</span> : null}
      <div className="ds-dialog-header__text">
        <h2 id={titleId} className="ds-section-title">{title}</h2>
        {description ? <p id={descriptionId} className="ds-dialog-header__description">{description}</p> : null}
      </div>
      {trailing}
    </div>
  </div>
);

export const DialogBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...rest }) => (
  <div className={join('ds-panel-body ds-dialog-body', className)} {...rest} />
);

export const DialogActions: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...rest }) => (
  <div className={join('ds-panel-actions', className)} {...rest} />
);
