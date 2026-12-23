import React from 'react';
import { REVIEW_CONFIG, isReviewNoteTooLong, reviewNoteLength } from '../../../shared/config/reviewConfig';
import { questionWithoutOptional } from '../../../shared/engine/cycleEndNote';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { TextArea } from '../../design-system';

export interface ReviewNoteFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** The question. It stays above the field, so it can still be read while answering. */
  label: string;
}

/**
 * The one text field of every review (ADR-042 §4). Text over the ceiling is kept and counted,
 * never cut: the counter turns to danger and the card blocks its decisions until it is shortened.
 */
export const ReviewNoteField: React.FC<ReviewNoteFieldProps> = ({ id, value, onChange, label }) => {
  const length = reviewNoteLength(value);
  const isTooLong = isReviewNoteTooLong(value);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-bold text-role-primary leading-relaxed text-start">
        {label}
      </label>
      <TextArea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        aria-invalid={isTooLong || undefined}
        aria-describedby={length > 0 ? `${id}-count` : undefined}
        style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
      />
      {length > 0 ? (
        <p id={`${id}-count`} className={isTooLong ? 'ds-field-error' : 'text-xs text-role-muted text-start'}>
          {toPersianDigits(length)} از {toPersianDigits(REVIEW_CONFIG.noteMaxChars)}
        </p>
      ) : null}
    </div>
  );
};

/** Why the decisions are off: names the answers to shorten. Always mounted, so it is announced. */
export const TooLongNotice: React.FC<{ id: string; labels: string[] }> = ({ id, labels }) => (
  <div role="status" id={id}>
    {labels.length > 0 ? (
      <p className="ds-field-error">
        برای ثبت تصمیم، {labels.map((l) => `«${questionWithoutOptional(l)}»`).join(' و ')} را تا{' '}
        {toPersianDigits(REVIEW_CONFIG.noteMaxChars)} نویسه کوتاه کن.
      </p>
    ) : null}
  </div>
);
