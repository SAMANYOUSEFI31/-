import React, { useRef } from 'react';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { RotateCcw, AlertTriangle } from 'lucide-react';

export interface ResetConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * Accessible reset confirmation — Dialog primitive with alert semantics.
 * Initial focus stays on Cancel; backdrop does not confirm destructive reset.
 */
export const ResetConfirmationModal: React.FC<ResetConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm
}) => {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      alert
      size="md"
      titleId="reset-confirmation-title"
      descriptionId="reset-confirmation-description"
      initialFocusRef={cancelButtonRef}
      autoFocusFirst={false}
      panelClassName="border border-alert-subtle/40 overflow-hidden"
    >
        <div className="p-5 sm:p-6 border-b border-standard flex items-center gap-3 shrink-0">
          <div className="w-12 h-12 radius-component bg-alert-subtle border border-alert-subtle flex items-center justify-center text-alert shrink-0">
            <RotateCcw className="w-6 h-6" />
          </div>
          <div>
            <h3 id="reset-confirmation-title" className="font-bold text-base text-role-primary">
              بازنشانی داده‌های سامانه
            </h3>
            <p className="text-xs text-alert mt-0.5 flex items-center gap-1 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>بازگشت به مقادیر اولیه سیستم بوشیدو</span>
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain flex-1 min-h-0 space-y-4">
          <p
            id="reset-confirmation-description"
            className="text-xs text-role-secondary leading-relaxed surface-z2 border-standard radius-card p-4 text-right"
          >
            همهٔ لاگ‌ها و چرخه‌های محلی پاک می‌شوند و نمونهٔ اولیه جایگزین می‌شود. این کار برگشت ندارد.
          </p>
        </div>

        <div className="p-4 sm:p-5 border-t border-standard surface-z3 flex items-center justify-start gap-2.5 shrink-0">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onClose}
            className="btn-contract-secondary px-4 py-2.5 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical touch-manipulation"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="btn-contract-danger font-bold px-5 py-2.5 min-h-[44px] radius-component text-xs flex items-center gap-1.5 shadow-subtle focus-ring-tactical touch-manipulation"
          >
            <RotateCcw className="w-4 h-4 text-white" />
            <span>بازنشانی داده‌ها</span>
          </button>
        </div>
    </Dialog>
  );
};
