import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CustomHabitFields } from './CustomHabitFields';
import { validateCustomHabitTitle } from './customHabitDefaults';

export interface CustomHabitPromptProps {
  isOpen: boolean;
  onDismiss: () => void;
  onSave: (input: { customHabitTitle?: string; customHabitSubtitle?: string }) => void;
}

/**
 * Gentle first-entry / post-onboarding prompt when the active cycle
 * still uses the unnamed default 5th habit.
 */
export const CustomHabitPrompt: React.FC<CustomHabitPromptProps> = ({
  isOpen,
  onDismiss,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [attempted, setAttempted] = useState(false);

  if (!isOpen) return null;

  const titleError = validateCustomHabitTitle(title);

  const handleSave = () => {
    setAttempted(true);
    if (titleError) return;
    const trimmed = title.trim();
    onSave({
      customHabitTitle: trimmed || undefined,
      customHabitSubtitle: subtitle.trim() || undefined,
    });
  };

  const handleDefault = () => {
    setTitle('');
    setSubtitle('');
    onSave({});
    onDismiss();
  };

  return (
    <aside
      id="custom-habit-prompt"
      className="surface-z1 border-standard radius-card p-4 sm:p-5 shadow-subtle space-y-3 animate-in fade-in motion-reduce:animate-none"
      dir="rtl"
      role="region"
      aria-labelledby="custom-habit-prompt-title"
      aria-describedby="custom-habit-prompt-desc"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2
            id="custom-habit-prompt-title"
            className="text-sm font-black text-role-primary"
          >
            عادت پنجم را نام بگذار
          </h2>
          <p
            id="custom-habit-prompt-desc"
            className="text-xs text-role-secondary leading-relaxed text-right"
          >
            چهار عادت اصلی مشترک‌اند. این یکی تعهد شخصی توست — کوتاه، روشن، قابل اجرا.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="btn-contract-ghost w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical cursor-pointer"
          aria-label="بستن پیشنهاد نام‌گذاری عادت پنجم"
          title="بستن"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="surface-z2 border-standard radius-card p-3.5">
        <CustomHabitFields
          idPrefix="battlefield-habit-prompt"
          title={title}
          subtitle={subtitle}
          onTitleChange={setTitle}
          onSubtitleChange={setSubtitle}
          compact
          onUseDefault={handleDefault}
        />
        {attempted && titleError && (
          <p role="alert" className="text-[11px] text-alert mt-2 leading-relaxed">
            {titleError}
          </p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-start gap-2">
        <button
          type="button"
          onClick={handleSave}
          className="btn-contract-primary px-4 py-2.5 min-h-[44px] radius-component text-xs font-bold whitespace-nowrap touch-manipulation focus-ring-tactical cursor-pointer"
        >
          ذخیره عادت پنجم
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="btn-contract-secondary px-4 py-2.5 min-h-[44px] radius-component text-xs font-bold whitespace-nowrap touch-manipulation focus-ring-tactical cursor-pointer"
        >
          بعداً
        </button>
      </div>
    </aside>
  );
};
