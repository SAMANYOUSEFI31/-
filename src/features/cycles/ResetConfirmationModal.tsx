import React, { useRef } from 'react';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { RotateCcw } from 'lucide-react';

export interface ResetConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  /** Signed in: server and device are wiped (ADR-027 §5). Guest: this device only. */
  isSignedIn?: boolean;
  isBusy?: boolean;
}

export const RESET_EFFECT_COPY = {
  title: 'بازنشانی همهٔ داده‌ها',
  signedIn:
    'چرخه‌ها، روزهای ثبت‌شده، مرورها و اهداف تو روی سرور و این دستگاه برای همیشه پاک می‌شوند. حساب، اشتراک و پیشرفت بوت‌کمپ می‌مانند.',
  guest: 'چرخه‌ها، روزهای ثبت‌شده، مرورها و اهداف روی این دستگاه برای همیشه پاک می‌شوند و نمونه برمی‌گردد.',
  irreversible: 'راه بازگرداندن نیست.',
  confirm: 'بازنشانی',
  busy: 'در حال پاک‌سازی',
  cancel: 'انصراف',
} as const;

/**
 * Irreversible reset confirmation: names the exact effect and what stays; focus starts on Cancel;
 * the backdrop never confirms.
 */
export const ResetConfirmationModal: React.FC<ResetConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isSignedIn = false,
  isBusy = false,
}) => {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={isOpen}
      onClose={isBusy ? () => {} : onClose}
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
        <h3 id="reset-confirmation-title" className="font-bold text-base text-role-primary">
          {RESET_EFFECT_COPY.title}
        </h3>
      </div>

      <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain flex-1 min-h-0">
        <div
          id="reset-confirmation-description"
          className="text-xs text-role-secondary leading-relaxed surface-z2 border-standard radius-card p-4 text-right space-y-2"
        >
          <p>{isSignedIn ? RESET_EFFECT_COPY.signedIn : RESET_EFFECT_COPY.guest}</p>
          <p className="font-bold text-alert">{RESET_EFFECT_COPY.irreversible}</p>
        </div>
      </div>

      <div className="p-4 sm:p-5 border-t border-standard surface-z3 flex items-center justify-start gap-2.5 shrink-0">
        <button
          ref={cancelButtonRef}
          type="button"
          onClick={onClose}
          disabled={isBusy}
          className="btn-contract-secondary px-4 py-2.5 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical touch-manipulation"
        >
          {RESET_EFFECT_COPY.cancel}
        </button>
        <button
          id="reset-confirmation-confirm-btn"
          type="button"
          onClick={onConfirm}
          disabled={isBusy}
          aria-busy={isBusy}
          className="btn-contract-danger font-bold px-5 py-2.5 min-h-[44px] radius-component text-xs flex items-center gap-1.5 shadow-subtle focus-ring-tactical touch-manipulation whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4 text-white" />
          <span>{isBusy ? RESET_EFFECT_COPY.busy : RESET_EFFECT_COPY.confirm}</span>
        </button>
      </div>
    </Dialog>
  );
};
