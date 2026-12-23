import React, { useState } from 'react';
import { Button, TextField } from '../../design-system';
import { wipeAccountScopedLocalData } from '../../sync/logoutWipe';

/** The server's own sentence (wait time, wrong code, admin account), else the general one. */
async function refusalMessage(res: Response | null, fallbackFa: string): Promise<string> {
  const body = await res?.json().catch(() => null);
  return typeof body?.messageFa === 'string' && body.messageFa ? body.messageFa : fallbackFa;
}

export function DeleteAccountPanel({
  authToken,
  ownerId,
  onDeleted,
  onShowToast,
  defaultOpen = false,
}: {
  authToken: string | null;
  ownerId: string | null;
  onDeleted: () => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  /** The dedicated page shows the form at once; in «حریم خصوصی و داده‌ها» one button opens it. */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);

  const sendOtp = async () => {
    if (!authToken) return;
    const res = await fetch('/api/me/delete-account/send-otp', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    }).catch(() => null);
    if (!res || !res.ok) {
      onShowToast?.(await refusalMessage(res, 'ارسال کد تأیید انجام نشد.'), 'error');
      return;
    }
    const body = await res.json().catch(() => null);
    // Test environment only: there is no SMS, so the code comes back with the answer.
    if (typeof body?.debugCode === 'string') setOtpCode(body.debugCode);
    onShowToast?.('کد تأیید حذف حساب فرستاده شد.', 'info');
  };

  const submit = async () => {
    if (!authToken || busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/me/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          confirm: 'DELETE_ACCOUNT',
          ...(password ? { password } : {}),
          ...(otpCode ? { otpCode } : {}),
        }),
      }).catch(() => null);
      if (!res || !res.ok) {
        onShowToast?.(
          await refusalMessage(res, 'حذف حساب انجام نشد. رمز یا کد را دوباره بررسی کن.'),
          'error'
        );
        return;
      }
      wipeAccountScopedLocalData(ownerId);
      onDeleted();
    } finally {
      setBusy(false);
    }
  };

  // Settings page type (ADR-039): no box inside the card and no tone on the title; the danger tone
  // lives on the buttons only. The irreversible step names its effect before it asks.
  if (!open) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-role-secondary leading-relaxed text-start">
          حساب و همهٔ داده‌ها برای همیشه پاک می‌شوند؛ این کار برگشت ندارد.
        </p>
        <Button variant="danger-subtle" type="button" id="delete-account-open-btn" onClick={() => setOpen(true)} aria-expanded={false}>
          حذف حساب
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3" id="delete-account-form">
      <p className="text-sm font-bold text-role-primary">حذف حساب</p>
      <p className="text-sm text-role-secondary leading-relaxed text-start">
        حساب و داده‌های تمرین برای همیشه پاک می‌شوند. سوابق مالی بدون هویت تو نگه داشته می‌شوند. این کار برگشت ندارد.
        برای تأیید، کد پیامکی را بنویس، یا رمزت را اگر گذاشته‌ای.
      </p>
      <div className="flex flex-wrap gap-2">
        <TextField
          id="delete-account-otp"
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value)}
          placeholder="کد تأیید"
          aria-label="کد تأیید"
          inputMode="numeric"
          autoComplete="one-time-code"
        />
        <Button variant="secondary" type="button" onClick={() => void sendOtp()}>
          ارسال کد
        </Button>
      </div>
      <TextField
        id="delete-account-password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="یا رمز، اگر گذاشته‌ای"
        aria-label="رمز"
        autoComplete="current-password"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          type="button"
          id="delete-account-submit-btn"
          disabled={busy || (!password && !otpCode)}
          onClick={() => void submit()}
        >
          حذف حساب
        </Button>
        {!defaultOpen ? (
          <Button variant="ghost" type="button" onClick={() => setOpen(false)} disabled={busy}>
            انصراف
          </Button>
        ) : null}
      </div>
    </div>
  );
}
