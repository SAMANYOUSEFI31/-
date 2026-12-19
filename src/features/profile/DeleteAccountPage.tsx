import React, { useState } from 'react';
import { Button, TextField } from '../../design-system';
import { clearSessionToken, readSessionToken, writeSessionToken } from '../../shared/auth/sessionTokenStore';
import { wipeAccountScopedLocalData } from '../../sync/logoutWipe';
import { DeleteAccountPanel } from './DeleteAccountPanel';

export function DeleteAccountPage() {
  const token = readSessionToken();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [session, setSession] = useState(token);
  const [ownerId, setOwnerId] = useState<string | null>(null);

  const login = async () => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ phoneNumber: phone, password }),
    }).catch(() => null);
    if (!res || !res.ok) {
      setLoginError('ورود انجام نشد.');
      return;
    }
    const body = await res.json().catch(() => null);
    if (body?.token) writeSessionToken(body.token);
    const next = body?.token || readSessionToken();
    setSession(next);
    if (next) {
      const me = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${next}` } }).catch(() => null);
      const meBody = me && me.ok ? await me.json().catch(() => null) : null;
      setOwnerId(meBody?.user?.id ?? null);
    }
  };

  return (
    <main className="min-h-screen surface-z0 p-6">
      <div className="max-w-lg mx-auto surface-z1 border-standard radius-overlay p-6 space-y-4">
        <h1 className="text-base font-bold text-role-primary">حذف حساب بوشیدو</h1>
        <p className="text-xs text-role-secondary leading-relaxed text-start">
          این صفحه همان حذف درون‌برنامه‌ای است. پس از ورود، رمز یا کد تأیید لازم است.
        </p>
        {!session ? (
          <div className="space-y-3">
            <TextField id="delete-page-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="شماره موبایل" />
            <TextField id="delete-page-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="رمز عبور" />
            {loginError ? <p className="text-xs text-role-secondary">{loginError}</p> : null}
            <Button variant="primary" type="button" onClick={() => void login()} className="whitespace-nowrap min-h-11">
              ورود
            </Button>
          </div>
        ) : (
          <DeleteAccountPanel
            authToken={session}
            ownerId={ownerId}
            onDeleted={() => {
              wipeAccountScopedLocalData(ownerId);
              clearSessionToken();
              setSession(null);
              setOwnerId(null);
            }}
          />
        )}
      </div>
    </main>
  );
}
