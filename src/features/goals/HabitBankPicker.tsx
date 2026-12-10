import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  HABIT_BANK_VERSION,
  INTENTION_TEMPLATE_BANK_ID,
  listEveryDayHabitBankItems,
  listHabitBankByDimension,
  resolveHabitDaysOfWeek,
  type HabitBankItem,
  type HabitDimensionId,
} from '../../data/habitBank';
import { trackProductEvent } from '../../shared/analytics';
import { DimensionChips } from './DimensionChips';
import { formatImplementationIntention } from './implementationIntention';
import { toPersianDigits } from '../../shared/utils/numberUtils';

export type HabitBankPickerContext = 'goal_habit' | 'home_fifth';

export interface HabitBankPickerProps {
  context: HabitBankPickerContext;
  /** When set, filter bank by this dimension (goal create). */
  dimensionFilter?: HabitDimensionId | '' | null;
  /** Home 5th habit: every-day items only. */
  everyDayOnly?: boolean;
  onPick: (item: HabitBankItem) => void;
  onClose?: () => void;
  selectedBankItemId?: string | null;
}

/**
 * Habit Bank picker — filter by dimension only (no search v1).
 * Emits bank_opened {context} once on mount.
 */
export const HabitBankPicker: React.FC<HabitBankPickerProps> = ({
  context,
  dimensionFilter = '',
  everyDayOnly = false,
  onPick,
  onClose,
  selectedBankItemId = null,
}) => {
  const [localDim, setLocalDim] = useState<HabitDimensionId | ''>(
    (dimensionFilter as HabitDimensionId | '') || ''
  );
  const shownRef = useRef(false);

  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'bank_opened',
      props: { context },
    });
  }, [context]);

  useEffect(() => {
    if (dimensionFilter) setLocalDim(dimensionFilter as HabitDimensionId | '');
  }, [dimensionFilter]);

  const items = useMemo(() => {
    const base = everyDayOnly
      ? listEveryDayHabitBankItems()
      : listHabitBankByDimension(localDim || undefined);
    if (everyDayOnly && localDim) {
      return base.filter((i) => i.dimension === localDim);
    }
    return base;
  }, [everyDayOnly, localDim]);

  return (
    <div className="space-y-3" dir="rtl" id={`habit-bank-picker-${context}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-bold text-role-primary">بانک عادت‌ها</h3>
          <p className="text-xs text-zinc-300 leading-relaxed text-right">
            انتخاب از کتابخانه؛ کپی می‌شود و بعداً با نسخهٔ بانک عوض نمی‌شود (نسخه{' '}
            {toPersianDigits(HABIT_BANK_VERSION)}).
          </p>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="btn-contract-ghost min-h-[44px] px-3 text-xs font-bold whitespace-nowrap focus-ring-tactical"
          >
            بستن
          </button>
        ) : null}
      </div>

      <DimensionChips value={localDim} onChange={setLocalDim} allowNone idPrefix={`bank-${context}`} />

      <ul className="space-y-2 max-h-64 overflow-y-auto overscroll-contain">
        {items.length === 0 ? (
          <li className="text-xs text-role-secondary leading-relaxed text-right px-1">
            موردی در این بُعد نیست.
          </li>
        ) : (
          items.map((item) => {
            const selected = selectedBankItemId === item.id;
            const days = resolveHabitDaysOfWeek(item);
            const everyDay = days.length === 7;
            const intentionLine = formatImplementationIntention(item);
            const isIntentionTemplate = item.id === INTENTION_TEMPLATE_BANK_ID;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onPick(item)}
                  className={`w-full text-start surface-z2 border-standard radius-component p-3 cursor-pointer transition-colors focus-ring-tactical ${
                    selected ? 'border-standard text-role-primary' : 'text-role-secondary hover:text-role-primary'
                  }`}
                >
                  <div className="font-bold text-xs sm:text-sm text-role-primary inline-flex items-center gap-1.5 max-w-full">
                    <span className="whitespace-nowrap truncate">{item.titleFa}</span>
                    {isIntentionTemplate ? (
                      <span className="text-role-muted font-medium whitespace-nowrap shrink-0">
                        · قالب قصد اجرا
                      </span>
                    ) : null}
                  </div>
                  <p className="text-micro text-zinc-300 leading-relaxed text-right mt-1">{item.doneFa}</p>
                  {intentionLine ? (
                    <p className="text-micro text-zinc-300 leading-relaxed text-right mt-1">{intentionLine}</p>
                  ) : null}
                  <p className="text-micro text-role-muted mt-1">
                    حداقل: {item.minimumFa}
                    {!everyDay ? ' · چندروز در هفته' : ''}
                  </p>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
};
