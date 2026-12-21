import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button, type ButtonProps } from '../../../design-system';

/**
 * InlineNotice (ADR-033, ds-gaps §7): the one in-page banner for a state of the current view
 * (future day, history, locked before start, archived …). One shape for every tone so that
 * banners differ only by meaning, never by size or spacing.
 *
 *  - tone neutral (default): a fact about the view; archived and locked are neutral too, since
 *    «read-only» is not a warning, a reward or a resolution.
 *  - tone info / danger / success: a DS feedback intent, with its own icon from the caller.
 *
 * Layout: icon tile + title/body; one action at the end (stacks under the text on narrow cards).
 */
export type InlineNoticeTone = 'neutral' | 'info' | 'danger' | 'success';

export interface InlineNoticeProps {
  id?: string;
  icon: LucideIcon;
  title: React.ReactNode;
  children?: React.ReactNode;
  tone?: InlineNoticeTone;
  /** One action (button). Rendered at the end, full width on phones. */
  action?: React.ReactNode;
  role?: 'status' | 'note';
  className?: string;
}

/** Shape, size and tone colors live in src/design-system/patterns.css (`.ds-notice`, ADR-039). */
export function InlineNotice({
  id,
  icon: Icon,
  title,
  children,
  tone = 'neutral',
  action,
  role = 'status',
  className = '',
}: InlineNoticeProps) {
  return (
    <div id={id} role={role} data-tone={tone} className={`ds-notice ${className}`.trim()}>
      <div className="ds-notice__main">
        <span className="ds-notice__chip" aria-hidden="true">
          <Icon />
        </span>
        <div className="ds-notice__text">
          <p className="ds-notice__title">{title}</p>
          {children ? <div className="ds-notice__body">{children}</div> : null}
        </div>
      </div>
      {action ? <div className="ds-notice__action">{action}</div> : null}
    </div>
  );
}

/** The shared action button inside an InlineNotice (secondary, 44px target). */
export const InlineNoticeAction: React.FC<Omit<ButtonProps, 'className' | 'style' | 'variant' | 'placement'>> = (props) => (
  <Button variant="secondary" {...props} />
);
