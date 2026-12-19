import React, { useState } from 'react';
import { Button, TextField } from '../../design-system';
import { wipeAccountScopedLocalData } from '../../sync/logoutWipe';

export function DeleteAccountPanel({
  authToken,
  ownerId,
  onDeleted,
  onShowToast,
}: {
  authToken: string | null;
  ownerId: string | null;
  onDeleted: () => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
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
      onShowToast?.('ارسال کد تأیید انجام نشد.', 'error');
      return;
    }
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
        onShowToast?.('حذف حساب انجام نشد. رمز یا کد را دوباره بررسی کن.', 'error');
        return;
      }
      wipeAccountScopedLocalData(ownerId);
      onDeleted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="surface-z2 border border-danger-subtle radius-container p-4 space-y-3">
      <h4 className="text-sm font-bold text-danger">حذف حساب</h4>
      <p className="text-xs text-role-secondary leading-relaxed text-start">
        حساب و داده‌های تمرین برای همیشه پاک می‌شوند. سوابق مالی بدون هویت تو نگه داشته می‌شوند. این کار برگشت ندارد.
      </p>
      <TextField
        id="delete-account-password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="رمز عبور"
        autoComplete="current-password"
      />
      <div className="flex flex-wrap gap-2">
        <TextField
          id="delete-account-otp"
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value)}
          placeholder="کد تأیید"
        />
        <Button variant="secondary" type="button" onClick={() => void sendOtp()} className="whitespace-nowrap min-h-11">
          ارسال کد
        </Button>
      </div>
      <Button
        variant="danger-subtle"
        type="button"
        disabled={busy || (!password && !otpCode)}
        onClick={() => void submit()}
        className="whitespace-nowrap min-h-11"
      >
        حذف حساب
      </Button>
    </div>
  );
}
