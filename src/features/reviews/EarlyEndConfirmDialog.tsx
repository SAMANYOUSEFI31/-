import React, { useRef } from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { Dialog } from '../../shared/components/overlay/Dialog';

import { Button } from '../../design-system';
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
        <div className="w-11 h-11 radius-container surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
          <Flag className="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 id="early-end-title" className="font-bold text-base text-role-primary leading-snug">
          پایان زودهنگام «{cycle.title}»
        </h3>
      </div>

      <div id="early-end-desc" className="space-y-2 text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-container p-4" dir="rtl">
        <p>امروز آخرین روز این چرخه حساب می‌شود و با همین ثبت‌ها بسته می‌شود؛ روزهای باقی‌مانده ثبت‌نشده حساب نمی‌شوند. با ذخیرهٔ مرور پایان، چرخه بایگانی می‌شود.</p>
        <p>چرخهٔ تازه را همین حالا می‌توانی بسازی؛ از فردا شروع می‌شود، چون هر روز فقط به یک چرخه تعلق دارد و امروز جزو همین چرخه است.</p>
      </div>

      <div className="flex items-center justify-start gap-2 pt-1" dir="rtl">
        <Button variant="primary"
          type="button"
          onClick={onConfirm}
          className="font-bold px-4 py-2 min-h-11 radius-control text-xs focus-ring-tactical"
        >
          پایان چرخه
        </Button>
        <Button variant="secondary"
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          className="px-4 py-2 min-h-11 radius-control text-xs font-bold focus-ring-tactical"
        >
          انصراف
        </Button>
      </div>
    </Dialog>
  );
};
