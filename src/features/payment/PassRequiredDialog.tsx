import React from 'react';
import { Ticket } from 'lucide-react';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { Button, DialogActions, DialogBody, DialogHeader } from '../../design-system';

export interface PassRequiredDialogProps {
  open: boolean;
  /** The reason sentence from the shared gate (passRequiredMessageFa); never a status code. */
  messageFa: string;
  onSeePasses: () => void;
  onClose: () => void;
}

/**
 * The pass gate's answer (ADR-040, الف۳): a calm dialog instead of an error toast. It says why,
 * keeps what the user typed (the form's draft is already saved), and offers one way forward.
 * Nothing here is an error: no danger tone, no code, no number like 402.
 */
export const PassRequiredDialog: React.FC<PassRequiredDialogProps> = ({ open, messageFa, onSeePasses, onClose }) => (
  <Dialog open={open} onClose={onClose} size="sm" titleId="pass-required-title" descriptionId="pass-required-desc">
    <div className="flex flex-col min-h-0" dir="rtl">
      <DialogHeader titleId="pass-required-title" title="گذرنامهٔ فصل لازم است" icon={<Ticket aria-hidden="true" />} />
      <DialogBody id="pass-required-desc" className="ds-confirm-body">
        <p>{messageFa}</p>
        <p>آنچه نوشته بودی روی همین دستگاه مانده است.</p>
      </DialogBody>
      <DialogActions>
        <Button variant="primary" type="button" id="pass-required-see-btn" onClick={onSeePasses}>
          دیدن گذرنامه‌ها
        </Button>
        <Button variant="ghost" type="button" onClick={onClose}>
          بعداً
        </Button>
      </DialogActions>
    </div>
  </Dialog>
);
