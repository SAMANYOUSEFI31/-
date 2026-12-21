import React from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '../../shared/components/overlay/ConfirmDialog';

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
    'فصل‌ها، روزهای ثبت‌شده، مرورها و اهداف تو روی سرور و این دستگاه برای همیشه پاک می‌شوند. حساب، گذرنامهٔ فصل و پیشرفت راهنما می‌مانند.',
  guest: 'فصل‌ها، روزهای ثبت‌شده، مرورها و اهداف روی این دستگاه برای همیشه پاک می‌شوند و نمونه برمی‌گردد.',
  irreversible: 'راه بازگرداندن نیست.',
  confirm: 'بازنشانی',
  busy: 'در حال پاک‌سازی',
  cancel: 'انصراف',
} as const;

/**
 * Irreversible reset confirmation: names the exact effect and what stays. Shared ConfirmDialog in
 * danger tone: an alertdialog, focus starts on «انصراف», the backdrop never confirms.
 */
export const ResetConfirmationModal: React.FC<ResetConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isSignedIn = false,
  isBusy = false,
}) => (
  <ConfirmDialog
    open={isOpen}
    id="reset-confirmation"
    tone="danger"
    icon={<RotateCcw aria-hidden="true" />}
    title={RESET_EFFECT_COPY.title}
    confirmLabel={isBusy ? RESET_EFFECT_COPY.busy : RESET_EFFECT_COPY.confirm}
    confirmIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
    cancelLabel={RESET_EFFECT_COPY.cancel}
    busy={isBusy}
    onConfirm={onConfirm}
    onCancel={onClose}
  >
    <p>{isSignedIn ? RESET_EFFECT_COPY.signedIn : RESET_EFFECT_COPY.guest}</p>
    <p className="font-bold text-role-primary">{RESET_EFFECT_COPY.irreversible}</p>
  </ConfirmDialog>
);
