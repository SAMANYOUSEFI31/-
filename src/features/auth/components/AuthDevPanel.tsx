import React from 'react';
import { ShieldCheck, User } from 'lucide-react';
import { Button } from '../../../design-system';

/** Local development only (`import.meta.env.DEV`); the server refuses quick login elsewhere. */
export const AuthDevPanel: React.FC<{
  busy: boolean;
  onQuickLogin: (role: 'admin' | 'test_user') => void;
}> = ({ busy, onQuickLogin }) => (
  <div className="space-y-2">
    <p className="text-xs text-role-muted text-start">فقط در اجرای محلی</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" type="button" onClick={() => onQuickLogin('admin')} disabled={busy}>
        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        <span>ورود مدیر</span>
      </Button>
      <Button variant="secondary" type="button" onClick={() => onQuickLogin('test_user')} disabled={busy}>
        <User className="w-4 h-4" aria-hidden="true" />
        <span>ورود کاربر تستی</span>
      </Button>
    </div>
  </div>
);
