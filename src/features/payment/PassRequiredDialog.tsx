import React, { useRef } from 'react';
import { Flag, Ticket } from 'lucide-react';
import type { PassGateReason } from '../../../shared/offer/entitlement';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { Button, DialogActions, DialogBody, DialogHeader } from '../../design-system';

export interface PassRequiredNotice {
  /** The reason sentence from the shared gate (passRequiredMessageFa); never a status code. */
  messageFa: string;
  reason?: PassGateReason;
}

export interface PassRequiredDialogProps {
  /** null = closed. */
  notice: PassRequiredNotice | null;
  onSeePasses: () => void;
  onStartSeason: () => void;
  onClose: () => void;
}

/**
 * The pass gate's answer (ADR-040, الف۳): a calm dialog instead of an error toast. It says why,
 * keeps what the user typed (the form's draft is already saved), and offers one way forward: the
 * passes, or the free first season when none was started yet (`season_first`, ADR-041).
 * Nothing here is an error: no danger tone, no code, no number like 402.
 */
export const PassRequiredDialog: React.FC<PassRequiredDialogProps> = ({ notice, onSeePasses, onStartSeason, onClose }) => {
  // The last notice stays while the dialog closes, so the text never changes under the user's eyes.
  const last = useRef<PassRequiredNotice | null>(null);
  if (notice) last.current = notice;
  const shown = notice ?? last.current;
  const seasonFirst = shown?.reason === 'season_first';
  return (
    <Dialog open={Boolean(notice)} onClose={onClose} size="sm" titleId="pass-required-title" descriptionId="pass-required-desc">
      <div className="flex flex-col min-h-0" dir="rtl">
        <DialogHeader
          titleId="pass-required-title"
          title={seasonFirst ? 'اول یک فصل شروع کن' : 'گذرنامهٔ فصل لازم است'}
          icon={seasonFirst ? <Flag aria-hidden="true" /> : <Ticket aria-hidden="true" />}
        />
        <DialogBody id="pass-required-desc" className="ds-confirm-body">
          <p>{shown?.messageFa}</p>
          <p>آنچه نوشته بودی روی همین دستگاه مانده است.</p>
        </DialogBody>
        <DialogActions>
          {seasonFirst ? (
            <Button variant="primary" type="button" id="pass-required-start-season-btn" onClick={onStartSeason}>
              شروع فصل
            </Button>
          ) : (
            <Button variant="primary" type="button" id="pass-required-see-btn" onClick={onSeePasses}>
              دیدن گذرنامه‌ها
            </Button>
          )}
          <Button variant="ghost" type="button" onClick={onClose}>
            بعداً
          </Button>
        </DialogActions>
      </div>
    </Dialog>
  );
};
