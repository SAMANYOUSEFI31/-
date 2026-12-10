import React, { useRef } from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../types';
import { Dialog } from '../../shared/components/overlay/Dialog';

export interface EarlyEndConfirmDialogProps {
  open: boolean;
  cycle: Cycle | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Early end of a cycle (ADR-023 §4). Not reversible in one tap, so it names the exact
 * effect and asks once. Cancel changes nothing. Confirm leads to the cycle-end review.
 * Opened from: cycle settings, weekly «پایان», and the create-cycle overlap error.
 */
export const EarlyEndConfirmDialog: React.FC<EarlyEndConfirmDialogProps> = ({ open, cycle, onCancel, onConfirm }) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  if (!cycle) return null;
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      alert
      size="md"
      titleId="early-end-title"
      descriptionId="early-end-desc"
      initialFocusRef={cancelRef}
      autoFocusFirst={false}
      panelClassName="p-5 sm:p-6 space-y-4 overflow-hidden"
    >
      <div className="flex items-center gap-3" dir="rtl">
        <div className="w-11 h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
          <Flag className="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 id="early-end-title" className="font-bold text-sm sm:text-base text-role-primary leading-snug">
          پایان زودهنگام «{cycle.title}»
        </h3>
      </div>

      <div id="early-end-desc" className="space-y-2 text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5" dir="rtl">
        <p>چرخه بایگانی می‌شود؛ روزهای باقی‌مانده ثبت‌نشده حساب نمی‌شوند؛ می‌توانی بلافاصله چرخهٔ تازه بسازی.</p>
        <p>امروز آخرین روز این چرخه حساب می‌شود و با همین ثبت‌ها بسته می‌شود.</p>
      </div>

      <div className="flex items-center justify-start gap-2 pt-1" dir="rtl">
        <button
          type="button"
          onClick={onConfirm}
          className="btn-contract-primary font-bold px-4 py-2 min-h-[44px] radius-component text-xs focus-ring-tactical"
        >
          پایان چرخه
        </button>
        <button
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          className="btn-contract-secondary px-3.5 py-2 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical"
        >
          انصراف
        </button>
      </div>
    </Dialog>
  );
};
