import React, { useRef } from 'react';
import { Dialog } from './Dialog';
import { Button, DialogActions, DialogBody, DialogHeader } from '../../../design-system';

/**
 * One confirm dialog for every step that asks once before it acts (ADR-039 §1 «فرم و دیالوگ»,
 * core rule: an irreversible step names its exact effect and asks once).
 * Anatomy: header (neutral icon, title, one line), body (the effect), actions (the confirming
 * action first, then «انصراف»). A destructive confirm is an alertdialog: focus starts on
 * «انصراف» and the backdrop never confirms. Tone lives on the button only, never on the header.
 */
export interface ConfirmDialogProps {
  open: boolean;
  /** Stable id prefix: `${id}-title`, `${id}-desc`, `${id}-confirm-btn`. */
  id: string;
  icon: React.ReactNode;
  title: React.ReactNode;
  /** One short line under the title (optional). */
  subtitle?: React.ReactNode;
  /** The exact effect. */
  children: React.ReactNode;
  confirmLabel: React.ReactNode;
  confirmIcon?: React.ReactNode;
  /** `danger` for a permanent loss; `primary` otherwise. */
  tone?: 'primary' | 'danger';
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  id,
  icon,
  title,
  subtitle,
  children,
  confirmLabel,
  confirmIcon,
  tone = 'primary',
  cancelLabel = 'انصراف',
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const destructive = tone === 'danger';
  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onCancel}
      isBusy={busy}
      alert={destructive}
      size="md"
      titleId={`${id}-title`}
      descriptionId={`${id}-desc`}
      initialFocusRef={destructive ? cancelRef : undefined}
      autoFocusFirst={!destructive}
    >
      <div className="flex flex-col min-h-0" dir="rtl">
        <DialogHeader titleId={`${id}-title`} title={title} icon={icon} description={subtitle} />
        <DialogBody id={`${id}-desc`} className="ds-confirm-body">
          {children}
        </DialogBody>
        <DialogActions>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            id={`${id}-confirm-btn`}
            type="button"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy || undefined}
          >
            {confirmIcon}
            <span>{confirmLabel}</span>
          </Button>
          <Button variant="secondary" ref={cancelRef} type="button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
        </DialogActions>
      </div>
    </Dialog>
  );
};
