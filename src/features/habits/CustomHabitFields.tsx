import React, { useId, useMemo } from 'react';
import { Briefcase } from 'lucide-react';
import {
  FIFTH_HABIT_DEFAULT_TITLE_FA,
  FIFTH_HABIT_EXAMPLES,
  validateCustomHabitTitle,
} from './customHabitDefaults';

import { Button, TextField } from '../../design-system';
export interface CustomHabitFieldsProps {
  title: string;
  subtitle: string;
  onTitleChange: (value: string) => void;
  onSubtitleChange: (value: string) => void;
  idPrefix?: string;
  required?: boolean;
  /** Compact layout for banners / first-entry prompts */
  compact?: boolean;
  showSkipHint?: boolean;
  onUseDefault?: () => void;
}

/**
 * Shared inputs for the user-defined 5th foundation habit (hardTask slot).
 * Skippable: empty title keeps the default «عادت پنجم» label in the battlefield.
 */
export const CustomHabitFields: React.FC<CustomHabitFieldsProps> = ({
  title,
  subtitle,
  onTitleChange,
  onSubtitleChange,
  idPrefix,
  required = false,
  compact = false,
  showSkipHint = true,
  onUseDefault,
}) => {
  const reactId = useId();
  const prefix = idPrefix || `custom-habit-${reactId}`;
  const titleError = useMemo(() => validateCustomHabitTitle(title), [title]);
  const showRequiredError = required && !title.trim();
  const errorMessage = showRequiredError
    ? 'برای ادامه، یک نام کوتاه بنویس یا از پیش‌فرض استفاده کن.'
    : titleError;

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex items-center gap-2 leading-none">
        <Briefcase className="w-3.5 h-3.5 text-role-secondary shrink-0" aria-hidden="true" />
        <span className="text-xs font-bold text-role-primary whitespace-nowrap">
          عادت پنجم (تعهد شخصی)
        </span>
      </div>
      {!compact && (
        <p className="text-xs text-role-muted leading-relaxed text-start">
          چهار عادت اصلی ثابت می‌مانند. عادت پنجم را خودت نام بگذار تا با زندگی و هدفت جور باشد.
        </p>
      )}

      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="نمونه‌های عادت پنجم"
      >
        {FIFTH_HABIT_EXAMPLES.map((example) => {
          const selected = title.trim() === example.title;
          return (
            <Button variant="secondary"
              key={example.title}
              type="button"
              onClick={() => {
                onTitleChange(example.title);
                onSubtitleChange(example.subtitle);
              }}
              className={`px-2 py-2 min-h-11 radius-control text-xs font-bold whitespace-nowrap touch-manipulation focus-ring-tactical cursor-pointer transition-colors ${
                selected ? 'border-control text-role-primary bg-selected' : ''
              }`}
              aria-pressed={selected}
            >
              {example.title}
            </Button>
          );
        })}
      </div>

      <div>
        <label htmlFor={`${prefix}-title`} className="text-xs font-bold text-role-secondary block mb-2">
          نام عادت پنجم
          {!required && (
            <span className="text-role-muted font-semibold ms-1">(اختیاری)</span>
          )}
        </label>
        <TextField
          id={`${prefix}-title`}
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          required={required}
          maxLength={80}
          aria-invalid={Boolean(errorMessage)}
          aria-describedby={errorMessage ? `${prefix}-title-error` : undefined}
          placeholder={`مثال: ${FIFTH_HABIT_EXAMPLES[0].title}`}
          
        />
        {errorMessage && (
          <p
            id={`${prefix}-title-error`}
            role="alert"
            className="text-xs text-danger mt-2 leading-relaxed text-start"
          >
            {errorMessage}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${prefix}-subtitle`} className="text-xs font-bold text-role-secondary block mb-2">
          معیار کوتاه اجرا
          <span className="text-role-muted font-semibold ms-1">(اختیاری)</span>
        </label>
        <TextField
          id={`${prefix}-subtitle`}
          type="text"
          value={subtitle}
          onChange={(e) => onSubtitleChange(e.target.value)}
          maxLength={160}
          placeholder="مثال: هر روز قبل از ظهر، بدون بهانهٔ شب"
          
        />
      </div>

      {showSkipHint && (
        <div className="flex justify-end pt-0.5">
          {onUseDefault && (
            <Button variant="ghost"
              type="button"
              onClick={onUseDefault}
              className="text-xs font-bold px-2 py-2 min-h-11 radius-control whitespace-nowrap touch-manipulation focus-ring-tactical cursor-pointer"
            >
              استفاده از پیش‌فرض
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
