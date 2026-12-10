import React, { useId } from 'react';
import {
  INTENTION_EXAMPLE_FA,
  INTENTION_FIELD_MAX,
  INTENTION_SECTION_HINT_FA,
  INTENTION_SECTION_LABEL_FA,
  type ImplementationIntentionSlots,
} from './implementationIntention';

export interface ImplementationIntentionFieldsProps {
  value: ImplementationIntentionSlots;
  onChange: (next: ImplementationIntentionSlots) => void;
  idPrefix?: string;
  /** Compact for nested habit forms */
  compact?: boolean;
}

/**
 * Optional if-then intention slots for custom / bank goal habits.
 * Goals management only — never mount on Battlefield tick surfaces.
 */
export const ImplementationIntentionFields: React.FC<ImplementationIntentionFieldsProps> = ({
  value,
  onChange,
  idPrefix,
  compact = false,
}) => {
  const reactId = useId();
  const prefix = idPrefix || `intention-${reactId}`;

  const setField = (key: keyof ImplementationIntentionSlots, raw: string) => {
    onChange({ ...value, [key]: raw });
  };

  return (
    <div className="space-y-2" dir="rtl">
      <div className="space-y-1">
        <span className="text-xs font-bold text-role-secondary block">
          {INTENTION_SECTION_LABEL_FA}
        </span>
        {!compact ? (
          <p className="text-[11px] text-zinc-300 leading-relaxed text-right">
            {INTENTION_SECTION_HINT_FA}
          </p>
        ) : null}
        <p className="text-[10px] text-role-muted leading-relaxed text-right">
          {INTENTION_EXAMPLE_FA}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${prefix}-cue`} className="text-micro text-role-muted block mb-1">
            محرک
          </label>
          <input
            id={`${prefix}-cue`}
            type="text"
            value={value.intentionCue ?? ''}
            maxLength={INTENTION_FIELD_MAX}
            onChange={(e) => setField('intentionCue', e.target.value)}
            placeholder="مثلاً پشت میز نشستی"
            className="w-full surface-z1 border-standard radius-component p-2.5 text-xs sm:text-sm text-role-primary focus-ring-neutral focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-action`} className="text-micro text-role-muted block mb-1">
            اقدام
          </label>
          <input
            id={`${prefix}-action`}
            type="text"
            value={value.intentionAction ?? ''}
            maxLength={INTENTION_FIELD_MAX}
            onChange={(e) => setField('intentionAction', e.target.value)}
            placeholder="مثلاً تایمر را بزن"
            className="w-full surface-z1 border-standard radius-component p-2.5 text-xs sm:text-sm text-role-primary focus-ring-neutral focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-obstacle`} className="text-micro text-role-muted block mb-1">
            مانع
          </label>
          <input
            id={`${prefix}-obstacle`}
            type="text"
            value={value.intentionObstacle ?? ''}
            maxLength={INTENTION_FIELD_MAX}
            onChange={(e) => setField('intentionObstacle', e.target.value)}
            placeholder="مثلاً پیام آمد"
            className="w-full surface-z1 border-standard radius-component p-2.5 text-xs sm:text-sm text-role-primary focus-ring-neutral focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-fallback`} className="text-micro text-role-muted block mb-1">
            جایگزین
          </label>
          <input
            id={`${prefix}-fallback`}
            type="text"
            value={value.intentionFallback ?? ''}
            maxLength={INTENTION_FIELD_MAX}
            onChange={(e) => setField('intentionFallback', e.target.value)}
            placeholder="مثلاً یک دقیقه فقط فایل را باز کن"
            className="w-full surface-z1 border-standard radius-component p-2.5 text-xs sm:text-sm text-role-primary focus-ring-neutral focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
