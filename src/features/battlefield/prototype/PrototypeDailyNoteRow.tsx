import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronUp, FileText, Plus } from 'lucide-react';
import { Button, RowButton, TextArea } from '../../../design-system';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';

export interface PrototypeDailyNoteRowProps {
  value: string;
  syncState: 'synced' | 'local' | 'saving';
  isLocked?: boolean;
  onChange: (nextValue: string) => void;
}

export const PrototypeDailyNoteRow: React.FC<PrototypeDailyNoteRowProps> = ({
  value,
  syncState,
  isLocked = false,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(() => value.trim().length > 0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelId = useId();
  const inputId = useId();

  useEffect(() => {
    if (value.trim().length > 0) {
      setIsOpen(true);
    }
  }, [value]);

  const handleOpen = () => {
    setIsOpen(true);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  if (!isOpen) {
    return (
      <section id="prototype-daily-note-section" aria-label="یادداشت روز">
        <div className="surface-z1 border-standard radius-container shadow-raised">
          <RowButton
            id="prototype-daily-note-toggle"
            type="button"
            disabled={isLocked}
            aria-expanded={false}
            aria-controls={panelId}
            onClick={handleOpen}
            className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-3 radius-container focus-ring-tactical"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-role-secondary leading-none">
              <Plus className="w-4 h-4 text-role-muted shrink-0" aria-hidden="true" />
              <span>یادداشت روز</span>
            </span>
            <span className="text-xs text-role-muted whitespace-nowrap">اختیاری</span>
          </RowButton>
        </div>
      </section>
    );
  }

  return (
    <section
      id="prototype-daily-note-section"
      aria-label="یادداشت روز"
      className="surface-z1 border-standard radius-container p-4 shadow-raised space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-2 text-sm font-bold text-role-primary leading-none"
        >
          <FileText className="w-4 h-4 text-role-secondary shrink-0" aria-hidden="true" />
          <span>یادداشت روز</span>
        </label>

        <div className="inline-flex items-center gap-2">
          <div className="inline-flex items-center gap-2 text-xs">
            {syncState === 'saving' ? (
              <span className="text-role-muted font-semibold whitespace-nowrap">
                در حال ذخیره…
              </span>
            ) : value.trim().length > 0 ? (
              <span
                className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                  syncState === 'synced' ? 'text-success' : 'text-role-secondary'
                }`}
              >
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {syncState === 'synced' ? 'همگام شد' : 'روی این دستگاه ذخیره شد'}
                </span>
              </span>
            ) : null}

            {value.length > 0 ? (
              <span className="text-role-muted font-mono whitespace-nowrap">
                {toPersianDigits(value.length)} نویسه
              </span>
            ) : null}
          </div>

          <Button
            variant="ghost"
            id="prototype-daily-note-collapse"
            type="button"
            aria-expanded={true}
            aria-controls={panelId}
            aria-label="بستن یادداشت روز"
            onClick={() => setIsOpen(false)}
            className="min-h-11 px-2 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap focus-ring-tactical"
          >
            <ChevronUp className="w-4 h-4 text-role-muted shrink-0" aria-hidden="true" />
            <span className="leading-none">بستن</span>
          </Button>
        </div>
      </div>

      <div id={panelId}>
        <TextArea
          id={inputId}
          ref={textareaRef}
          value={value}
          disabled={isLocked}
          rows={3}
          onChange={(e) => onChange(e.target.value)}
          placeholder="مشاهدهٔ کوتاه از امروز، مانع یا نکتهٔ فردا..."
        />
      </div>
    </section>
  );
};
