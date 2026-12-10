import React from 'react';
import { Eye } from 'lucide-react';
import { FIRST_RUN_COPY } from '../../engine/firstRun';

export interface SampleModeBarProps {
  onStartReal: () => void;
}

/**
 * Fixed «این نمونه است» bar (ADR-027 §2): shown on every tab while the sample is the
 * current cycle; never dismissible, so the user always knows nothing here is theirs.
 */
export const SampleModeBar: React.FC<SampleModeBarProps> = ({ onStartReal }) => (
  <div
    id="sample-mode-bar"
    role="status"
    className="sticky top-[var(--header-offset-mobile)] sm:top-[var(--header-offset-desktop)] z-[var(--z-sticky-subtab)] w-full surface-z1 border-b border-amber-subtle"
    dir="rtl"
  >
    <div className="mx-auto max-w-5xl px-4 py-2 flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-2 text-xs font-bold text-amber leading-none min-w-0">
        <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{FIRST_RUN_COPY.sampleBar}</span>
      </span>
      <button
        id="sample-mode-start-real-btn"
        type="button"
        onClick={onStartReal}
        className="btn-contract-primary min-h-[36px] px-3.5 py-1.5 radius-control text-xs font-black whitespace-nowrap shrink-0 focus-ring-tactical touch-manipulation cursor-pointer"
      >
        {FIRST_RUN_COPY.sampleBarAction}
      </button>
    </div>
  </div>
);

export default SampleModeBar;
