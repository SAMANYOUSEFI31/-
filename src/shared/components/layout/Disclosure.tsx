import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Disclosure (ADR-033, ds-gaps §7): an optional section that opens inside a card.
 * Z2 surface inside a Z1 card, no extra border (anti-boxification); full-width 44px summary row
 * with aria-expanded/aria-controls; the chevron turns, nothing else moves.
 */
export interface DisclosureProps {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  /** Stable ids for tests / deep links; generated when omitted. */
  id?: string;
  panelId?: string;
  className?: string;
  'data-testid'?: string;
}

export function Disclosure({ summary, children, defaultOpen = false, id, panelId, className = '', ...rest }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const auto = useId();
  const panel = panelId || `${auto}-panel`;
  return (
    <div className={`surface-z2 radius-control ${className}`.trim()} data-testid={rest['data-testid']}>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panel}
        className="w-full min-h-11 px-3 inline-flex items-center justify-between gap-2 text-xs font-bold text-role-primary radius-control focus-ring-tactical cursor-pointer"
      >
        <span className="leading-none text-start">{summary}</span>
        <ChevronDown
          className={`w-4 h-4 text-role-muted shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <div id={panel} className="px-3 pb-3">
          {children}
        </div>
      ) : null}
    </div>
  );
}
