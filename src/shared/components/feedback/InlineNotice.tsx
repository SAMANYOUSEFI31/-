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

const TONE: Record<InlineNoticeTone, { box: string; tile: string; title: string }> = {
  neutral: { box: 'surface-z1 border-standard', tile: 'surface-z2 text-role-secondary', title: 'text-role-primary' },
  info: { box: 'bg-info-subtle border border-info-subtle', tile: 'surface-z2 text-info', title: 'text-role-primary' },
  danger: { box: 'bg-danger-subtle border border-danger-subtle', tile: 'surface-z2 text-danger', title: 'text-role-primary' },
  success: { box: 'bg-success-subtle border border-success-subtle', tile: 'surface-z2 text-success', title: 'text-role-primary' },
};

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
  const t = TONE[tone];
  return (
    <div id={id} role={role} className={`${t.box} radius-container p-4 ${className}`.trim()}>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`w-9 h-9 radius-control ${t.tile} flex items-center justify-center shrink-0`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className={`text-sm font-bold ${t.title}`}>{title}</p>
            {children ? <div className="text-xs text-role-secondary leading-relaxed text-start">{children}</div> : null}
          </div>
        </div>
        {action ? <div className="w-full sm:w-auto shrink-0">{action}</div> : null}
      </div>
    </div>
  );
}

/** The shared action button inside an InlineNotice (secondary, 44px target). */
export const InlineNoticeAction: React.FC<ButtonProps> = ({ className = '', ...rest }) => (
  <Button
    variant="secondary"
    size="md"
    className={`w-full sm:w-auto font-bold text-xs radius-control focus-ring-tactical ${className}`}
    {...rest}
  />
);
