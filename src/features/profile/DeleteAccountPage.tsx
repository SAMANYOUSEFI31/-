import React, { useState } from 'react';
import { Button, Card } from '../../design-system';
import { clearSessionToken, readSessionToken, writeSessionToken } from '../../shared/auth/sessionTokenStore';
import { wipeAccountScopedLocalData } from '../../sync/logoutWipe';
import { getActiveAccountId, setActiveAccountId } from '../../sync/storageUtils';
import { AuthModal } from '../auth/AuthModal';
import { DeleteAccountPanel } from './DeleteAccountPanel';

/** `/delete-account`: the public address of account deletion, with the app's own sign-in. */
export function DeleteAccountPage() {
  const [session, setSession] = useState(readSessionToken);
  const [ownerId, setOwnerId] = useState<string | null>(() => (readSessionToken() ? getActiveAccountId() : null));
  const [signingIn, setSigningIn] = useState(false);
  const [notice, setNotice] = useState('');

  return (
    <main className="min-h-screen surface-z0 p-6" dir="rtl">
      <Card className="max-w-lg mx-auto space-y-4">
        <h1 className="ds-page-title">حذف حساب بوشیدو</h1>
        {!session ? (
          <div className="space-y-3">
            <p className="text-sm text-role-secondary leading-relaxed text-start">اول وارد همان حسابی شو که می‌خواهی حذف کنی.</p>
            <Button variant="primary" type="button" id="delete-page-signin-btn" onClick={() => setSigningIn(true)}>
              ورود
            </Button>
          </div>
        ) : (
          <DeleteAccountPanel
            defaultOpen
            authToken={session}
            ownerId={ownerId}
            onShowToast={setNotice}
            onDeleted={() => {
              wipeAccountScopedLocalData(ownerId);
              clearSessionToken();
              setActiveAccountId(null);
              setSession(null);
              setOwnerId(null);
              setNotice('حساب حذف شد.');
            }}
          />
        )}
        <p role="status" className="text-sm text-role-secondary leading-relaxed text-start">{notice}</p>
      </Card>
      <AuthModal
        isOpen={signingIn}
        onClose={() => setSigningIn(false)}
        onAuthSuccess={(token, user) => {
          writeSessionToken(token);
          setActiveAccountId(user.id);
          setSession(token);
          setOwnerId(user.id);
          setNotice('');
        }}
      />
    </main>
  );
}
