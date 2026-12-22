import React, { useRef } from 'react';
import { CloudOff, LogOut } from 'lucide-react';
import { ConfirmDialog } from '../../shared/components/overlay/ConfirmDialog';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import type { UnsentWrites } from '../../sync/unsentWrites';

export interface LogoutUnsentDialogProps {
  /** null = closed. */
  unsent: UnsentWrites | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Logout with writes that exist only on this device: names what is lost and how to keep it. */
export const LogoutUnsentDialog: React.FC<LogoutUnsentDialogProps> = ({ unsent, onCancel, onConfirm }) => {
  // The last counts stay readable while the dialog animates out.
  const shown = useRef<UnsentWrites>({ waiting: 0, heldForPass: 0 });
  if (unsent) shown.current = unsent;
  const { waiting, heldForPass } = shown.current;
  return (
    <ConfirmDialog
      open={unsent !== null}
      id="logout-unsent"
      icon={<CloudOff aria-hidden="true" />}
      title="هنوز همه‌چیز ارسال نشده"
      tone="danger"
      confirmLabel="خروج و حذف"
      confirmIcon={<LogOut aria-hidden="true" />}
      cancelLabel="ماندن"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {waiting > 0 ? (
        <p>{toPersianDigits(waiting)} تغییر فقط روی همین دستگاه است. اگر بمانی، با وصل شدن اینترنت خودش ارسال می‌شود.</p>
      ) : null}
      {heldForPass > 0 ? (
        <p>{toPersianDigits(heldForPass)} فصل یا هدف تازه منتظر گذرنامه مانده و فقط روی همین دستگاه است.</p>
      ) : null}
      <p>با خروج، این‌ها برای همیشه پاک می‌شوند.</p>
    </ConfirmDialog>
  );
};
