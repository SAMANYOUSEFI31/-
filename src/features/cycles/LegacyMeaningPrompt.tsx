import React from 'react';
import { X, Feather } from 'lucide-react';

export interface LegacyMeaningPromptProps {
  onWriteMeaning: () => void;
  onDismiss: () => void;
}

/**
 * Calm dismissible prompt for cycles migrated with meaningSource=legacy_default.
 */
export const LegacyMeaningPrompt: React.FC<LegacyMeaningPromptProps> = ({
  onWriteMeaning,
  onDismiss,
}) => {
  return (
    <div
      id="battlefield-legacy-meaning-prompt"
      role="region"
      aria-labelledby="legacy-meaning-title"
      aria-describedby="legacy-meaning-description"
      className="surface-z1 border-standard radius-card p-3.5 sm:p-4 text-role-primary shadow-subtle"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 radius-component surface-z2 text-zinc-300 border-standard flex items-center justify-center shrink-0">
          <Feather className="w-4 h-4 text-zinc-300" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <h3 id="legacy-meaning-title" className="text-xs sm:text-sm font-bold text-role-primary">
                معنا یا چرایی چرخه
              </h3>
              <p
                id="legacy-meaning-description"
                className="text-xs text-zinc-300 leading-relaxed text-right"
              >
                معنای این چرخه را هنوز ننوشته‌ای
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="btn-contract-ghost w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
              title="فعلاً نه"
              aria-label="پنهان کردن یادآوری معنا"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onWriteMeaning}
              className="btn-contract-secondary min-h-[36px] text-xs font-bold px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
            >
              نوشتن معنا
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="btn-contract-ghost min-h-[36px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
            >
              فعلاً نه
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
