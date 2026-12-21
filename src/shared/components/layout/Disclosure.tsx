import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { RowButton } from '../../../design-system';

/**
 * Disclosure (ADR-033, ds-gaps §7): an optional section that opens inside a card.
 * Z2 surface inside a Z1 card, no extra border (anti-boxification); full-width 44px summary row
 * with aria-expanded/aria-controls; the chevron turns, nothing else moves.
 */
export interface DisclosureProps {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  /** Controlled mode: pass both to keep the section open while something needs it (e.g. a conflict). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Stable ids for tests / deep links; generated when omitted. */
  id?: string;
  panelId?: string;
  className?: string;
  'data-testid'?: string;
}

export function Disclosure({
  summary, children, defaultOpen = false, open: controlledOpen, onOpenChange, id, panelId, className = '', ...rest
}: DisclosureProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const auto = useId();
  const panel = panelId || `${auto}-panel`;
  return (
    <div className={`surface-z2 radius-control ${className}`.trim()} data-testid={rest['data-testid']}>
      <RowButton
        id={id}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panel}
      >
        <span className="leading-none text-start">{summary}</span>
        <ChevronDown
          className={`w-4 h-4 text-role-muted shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </RowButton>
      {open ? (
        <div id={panel} className="px-3 pb-3">
          {children}
        </div>
      ) : null}
    </div>
  );
}
