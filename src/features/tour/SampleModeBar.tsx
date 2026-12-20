import React from 'react';
import { Eye } from 'lucide-react';
import { FIRST_RUN_COPY } from '../../../shared/engine/firstRun';
import { PageContainer } from '../../shared/components/layout/PageContainer';

import { Button } from '../../design-system';
export interface SampleModeBarProps {
  onStartReal: () => void;
}

/**
 * Fixed «این نمونه است» bar (ADR-027 §2): shown on every tab while the sample is the
 * current cycle; never dismissible, so the user always knows nothing here is theirs.
 * Info intent (a fact, not a warning or a reward); the row sits in the same page column as the tab content.
 */
export const SampleModeBar: React.FC<SampleModeBarProps> = ({ onStartReal }) => (
  <div
    id="sample-mode-bar"
    role="status"
    className="sticky top-[var(--header-offset-mobile)] sm:top-[var(--header-offset-desktop)] layer-raised w-full surface-z1 border-b border-info-subtle"
    dir="rtl"
  >
    <PageContainer className="py-1 flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-2 text-xs font-bold text-info leading-none min-w-0">
        <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{FIRST_RUN_COPY.sampleBar}</span>
      </span>
      <Button variant="secondary"
        id="sample-mode-start-real-btn"
        type="button"
        onClick={onStartReal}
        className="shrink-0"
      >
        {FIRST_RUN_COPY.sampleBarAction}
      </Button>
    </PageContainer>
  </div>
);

export default SampleModeBar;
