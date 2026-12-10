import React, { useEffect, useRef, useState } from 'react';
import { Settings2 } from 'lucide-react';
import type { Cycle } from '../../types';
import type { FeatureFlags } from '../../config/featureFlags';
import { isValidCycleMeaning, MEANING_MIN_NON_SPACE_CHARS } from '../../config/cycleConfig';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { CustomHabitFields } from '../habits/CustomHabitFields';
import { HomeFifthHabitBankPicker } from '../goals/HomeFifthHabitBankPicker';
import { applyCycleSettings, draftFromCycle, type CycleSettingsDraft } from './cycleSettings';

export interface CycleSettingsSheetProps {
  open: boolean;
  cycle: Cycle | null;
  featureFlags?: FeatureFlags | null;
  onClose: () => void;
  onUpdateCycle: (updated: Cycle) => void | Promise<void>;
  /** ADR-023 §4: shown only while the cycle can end early (inside its period). */
  onRequestEarlyEnd?: (cycleId: string) => void;
  canEndEarly?: boolean;
  showToast: (
    msg: string,
    type?: 'success' | 'error' | 'warning' | 'info',
    duration?: number,
    action?: { label: string; onClick: () => void }
  ) => void;
}

/** Undo window for a reversible save (product rule: toast with Undo ≥ 10s). */
export const CYCLE_SETTINGS_UNDO_MS = 10_000;

/**
 * Current-cycle settings (ADR-026 §2): meaning, fifth habit, title.
 * Owned by Command; also opened by weekly review «تنظیم مسیر».
 * Reversible: saves at once and offers «بازگردانی». The draft survives closing the dialog
 * (it resets only when another cycle is opened or after a successful save).
 */
export const CycleSettingsSheet: React.FC<CycleSettingsSheetProps> = ({
  open,
  cycle,
  featureFlags = null,
  onClose,
  onUpdateCycle,
  onRequestEarlyEnd,
  canEndEarly = false,
  showToast,
}) => {
  const [draft, setDraft] = useState<CycleSettingsDraft | null>(cycle ? draftFromCycle(cycle) : null);
  const [meaningError, setMeaningError] = useState<string | null>(null);
  const draftCycleIdRef = useRef<string | null>(cycle?.id ?? null);

  useEffect(() => {
    if (!cycle) return;
    if (draftCycleIdRef.current !== cycle.id || !draft) {
      draftCycleIdRef.current = cycle.id;
      setDraft(draftFromCycle(cycle));
      setMeaningError(null);
    }
  }, [cycle, draft]);

  if (!cycle || !draft) return null;

  const update = (patch: Partial<CycleSettingsDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidCycleMeaning(draft.targetTheme)) {
      setMeaningError(
        `معنا یا چرایی چرخه باید حداقل ${toPersianDigits(MEANING_MIN_NON_SPACE_CHARS)} نویسه باشد.`
      );
      return;
    }
    const previous = cycle;
    const next = applyCycleSettings(cycle, draft);
    void onUpdateCycle(next);
    draftCycleIdRef.current = null; // re-seed from the saved cycle next time
    onClose();
    showToast('تنظیمات چرخه ذخیره شد.', 'success', CYCLE_SETTINGS_UNDO_MS, {
      label: 'بازگردانی',
      onClick: () => {
        void onUpdateCycle(previous);
        draftCycleIdRef.current = null;
      },
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      titleId="cycle-settings-title"
    >
      <form onSubmit={handleSave} className="flex flex-col max-h-[85dvh]" dir="rtl">
        <div className="px-5 pt-5 pb-3 flex items-center gap-3 border-b border-subtle shrink-0">
          <span className="inline-flex h-[1lh] w-[1lh] shrink-0 items-center justify-center">
            <Settings2 className="w-5 h-5 text-role-secondary" aria-hidden="true" />
          </span>
          <h2 id="cycle-settings-title" className="text-base font-bold text-role-primary leading-snug">
            تنظیمات چرخه
          </h2>
        </div>

        <div className="px-5 py-4 space-y-5 overflow-y-auto overscroll-contain">
          <div className="space-y-1.5">
            <label htmlFor="cycle-settings-meaning" className="text-xs font-bold text-role-primary block">
              معنا یا چرایی چرخه
            </label>
            <textarea
              id="cycle-settings-meaning"
              value={draft.targetTheme}
              onChange={(e) => {
                update({ targetTheme: e.target.value });
                if (meaningError) setMeaningError(null);
              }}
              rows={3}
              aria-invalid={Boolean(meaningError)}
              aria-describedby={meaningError ? 'cycle-settings-meaning-error' : undefined}
              className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component p-2.5 text-sm text-role-primary focus:outline-none resize-none leading-relaxed"
              style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
            />
            {meaningError && (
              <p id="cycle-settings-meaning-error" role="alert" className="text-micro text-alert leading-relaxed">
                {meaningError}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-role-primary">عادت پنجم</h3>
            <CustomHabitFields
              idPrefix="cycle-settings-habit"
              title={draft.customHabitTitle}
              subtitle={draft.customHabitSubtitle}
              onTitleChange={(v) => update({ customHabitTitle: v, customHabitBankId: undefined })}
              onSubtitleChange={(v) => update({ customHabitSubtitle: v })}
              onUseDefault={() => update({ customHabitTitle: '', customHabitSubtitle: '', customHabitBankId: null })}
            />
            <HomeFifthHabitBankPicker
              featureFlags={featureFlags}
              selectedBankItemId={draft.customHabitBankId ?? cycle.customHabitBankId ?? null}
              onPick={(item) =>
                update({ customHabitTitle: item.titleFa, customHabitSubtitle: item.doneFa, customHabitBankId: item.id })
              }
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cycle-settings-title-input" className="text-xs font-bold text-role-primary block">
              عنوان
            </label>
            <input
              id="cycle-settings-title-input"
              type="text"
              value={draft.title}
              maxLength={120}
              onChange={(e) => update({ title: e.target.value })}
              className="w-full min-h-[44px] surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component px-2.5 text-sm text-role-primary focus:outline-none"
              style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}
            />
          </div>

          {onRequestEarlyEnd && canEndEarly ? (
            <div className="space-y-1.5 pt-1">
              <h3 className="text-xs font-bold text-role-primary">پایان زودهنگام</h3>
              <p className="text-micro text-role-secondary leading-relaxed">
                چرخه را امروز می‌بندی و به مرور پایان چرخه می‌روی.
              </p>
              <button
                id="cycle-settings-end-early-btn"
                type="button"
                onClick={() => onRequestEarlyEnd(cycle.id)}
                className="btn-contract-secondary min-h-[44px] px-4 radius-control text-xs font-bold focus-ring-tactical"
              >
                پایان چرخه
              </button>
            </div>
          ) : null}
        </div>

        <div className="px-5 py-3.5 border-t border-standard surface-z3 flex items-center justify-start gap-2.5 shrink-0">
          <button
            type="submit"
            disabled={draft.targetTheme.trim().length === 0}
            className="btn-contract-primary min-h-[44px] px-5 radius-control text-sm font-bold focus-ring-tactical"
          >
            ذخیره
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn-contract-ghost min-h-[44px] px-4 radius-control text-sm focus-ring-tactical"
          >
            انصراف
          </button>
        </div>
      </form>
    </Dialog>
  );
};
