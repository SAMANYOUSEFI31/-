import React, { useState } from 'react';
import type { GoalHabit } from '../../../shared/types';
import { RETURN_MOVE_MAX_CHARS } from '../../../shared/engine/returnMove';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { Button, TextField } from '../../design-system';

/** null when the text is empty (optional) or fits today's return move; else the sentence to show. */
export function hardDayIssue(text: string): string | null {
  const length = text.trim().length;
  return length > RETURN_MOVE_MAX_CHARS
    ? `${toPersianDigits(length)} از ${toPersianDigits(RETURN_MOVE_MAX_CHARS)} نویسه؛ کمی کوتاه‌ترش کن.`
    : null;
}

export interface HardDayFieldProps {
  id: string;
  value: string;
  onChange: (next: string) => void;
}

/**
 * «روز سخت» of a goal step (`minimumVersion`, ADR-052 §1). It is offered on the battlefield after a
 * day that fell short, so it may not be longer than a return move: counted and said, never cut.
 */
export const HardDayField: React.FC<HardDayFieldProps> = ({ id, value, onChange }) => {
  const issue = hardDayIssue(value);
  return (
    <div>
      <label htmlFor={id} className="text-xs text-role-secondary block mb-1 text-start leading-relaxed">
        در روز سخت، کمترینش چیست؟ (اختیاری)
      </label>
      <TextField
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="مثلاً فقط ۵ دقیقه"
        aria-invalid={issue ? true : undefined}
        aria-describedby={issue ? `${id}-limit` : undefined}
      />
      {issue ? (
        <p id={`${id}-limit`} role="status" className="ds-field-error">
          {issue}
        </p>
      ) : null}
    </div>
  );
};

export interface HardDayEditProps {
  habit: Pick<GoalHabit, 'id' | 'minimumVersion'>;
  onSave: (minimumVersion: string | null) => void;
}

/**
 * Writes «روز سخت» of a step that already exists, on the goal page. A step written in the season
 * form or on the battlefield is one line only, so this is where it gets its hard-day text.
 */
export function HardDayEdit({ habit, onSave }: HardDayEditProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const saved = habit.minimumVersion?.trim() || '';

  if (draft === null) {
    return (
      <Button variant="ghost" data-testid={`goal-habit-hard-day-edit-${habit.id}`} onClick={() => setDraft(saved)}>
        {saved ? 'ویرایش روز سخت' : 'افزودن روز سخت'}
      </Button>
    );
  }
  const issue = hardDayIssue(draft);
  return (
    <form
      className="space-y-2 w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (issue) return;
        if (draft.trim() !== saved) onSave(draft.trim() || null);
        setDraft(null);
      }}
    >
      <HardDayField id={`goal-habit-hard-day-${habit.id}`} value={draft} onChange={setDraft} />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" type="submit" disabled={Boolean(issue)}>
          ذخیره
        </Button>
        <Button variant="ghost" onClick={() => setDraft(null)}>
          انصراف
        </Button>
      </div>
    </form>
  );
}
