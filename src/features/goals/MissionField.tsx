import React from 'react';
import { TextField } from '../../design-system';
import { WeekdayPicker } from './WeekdayPicker';
import type { MissionDraft } from './missionGoal';

export const MISSION_PLACEHOLDER_FA = 'مثلاً روزی ۴۵ دقیقه مطالعهٔ تخصصی';

export interface MissionFieldProps {
  /** Id of the text input; the error and the weekday group derive theirs from it. */
  id: string;
  label: string;
  value: MissionDraft;
  onChange: (next: MissionDraft) => void;
  error?: string | null;
  disabled?: boolean;
  /** Sits beside the input (the Battlefield's «افزودن»). */
  action?: React.ReactNode;
}

/**
 * One daily step: a line of text, then its weekdays once something is written (ADR-041 §3).
 * The season form, the Battlefield and the goal form all use this one field.
 */
export const MissionField: React.FC<MissionFieldProps> = ({
  id,
  label,
  value,
  onChange,
  error = null,
  disabled = false,
  action,
}) => (
  <div className="space-y-2">
    <label htmlFor={id} className="text-xs font-bold text-role-secondary block">
      {label}
    </label>
    <div className="flex items-stretch gap-2">
      <TextField
        id={id}
        type="text"
        className="flex-1 min-w-0"
        value={value.text}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        placeholder={MISSION_PLACEHOLDER_FA}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {action}
    </div>
    {error ? (
      <p id={`${id}-error`} role="alert" className="ds-field-error">
        {error}
      </p>
    ) : null}
    {value.text.trim() ? (
      <WeekdayPicker
        value={value.daysOfWeek}
        onChange={(daysOfWeek) => onChange({ ...value, daysOfWeek })}
        idPrefix={id}
      />
    ) : null}
  </div>
);
