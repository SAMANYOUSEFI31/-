import React from 'react';
import { MONTH_REVIEW_COPY } from '../../../shared/config/reviewStrategicTurnCopy';

/** The answer of the month before, given back (ADR-046 §3): without it the question is paperwork. */
export const PreviousMonthNote: React.FC<{ note?: string | null }> = ({ note }) =>
  note ? (
    <div id="previous-month-note" className="surface-z2 radius-control p-3 space-y-1">
      <p className="text-xs text-role-secondary leading-relaxed">{MONTH_REVIEW_COPY.previousAnswerFa}</p>
      <p
        className="text-sm text-role-primary leading-relaxed whitespace-pre-line"
        style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
      >
        {note}
      </p>
    </div>
  ) : null;
