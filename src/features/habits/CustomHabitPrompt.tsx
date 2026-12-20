import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CustomHabitFields } from './CustomHabitFields';
import { validateCustomHabitTitle } from './customHabitDefaults';

import { Button, Card } from '../../design-system';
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
    <Card as="aside"
      id="custom-habit-prompt"
      className="space-y-3"
      dir="rtl"
      role="region"
      aria-labelledby="custom-habit-prompt-title"
      aria-describedby="custom-habit-prompt-desc"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2
            id="custom-habit-prompt-title"
            className="text-sm font-bold text-role-primary"
          >
            عادت پنجم را نام بگذار
          </h2>
          <p
            id="custom-habit-prompt-desc"
            className="text-xs text-role-secondary leading-relaxed text-start"
          >
            این یکی تعهد شخصی توست.
          </p>
        </div>
        <Button variant="icon"
          type="button"
          onClick={onDismiss}
          className="shrink-0"
          aria-label="بستن پیشنهاد نام‌گذاری عادت پنجم"
          title="بستن"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      <Card nested>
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
          <p role="alert" className="ds-field-error">
            {titleError}
          </p>
        )}
      </Card>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-start gap-2">
        <Button variant="primary"
          type="button"
          onClick={handleSave}
        >
          ذخیره عادت پنجم
        </Button>
        <Button variant="secondary"
          type="button"
          onClick={onDismiss}
        >
          بعداً
        </Button>
      </div>
    </Card>
  );
};
