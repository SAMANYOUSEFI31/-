import React, { useState } from 'react';
import { KeyRound, MessageSquare, Smartphone, X } from 'lucide-react';
import type { UserProfile } from '../../../shared/types';
import { toEnglishDigits, toPersianDigits } from '../../../shared/utils/numberUtils';
import { haptics } from '../../utils/haptics';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { Button, DialogBody, DialogHeader } from '../../design-system';
import { AuthDevPanel } from './components/AuthDevPanel';
import { AuthError, CodeField, PasswordField, PhoneField } from './components/AuthFields';
import { AuthRequestError, postAuth, profileFromServer } from './authApi';
import { clearPendingCode, readPendingCode, writePendingCode } from './pendingCode';

/**
 * phone → code: the one door, for a new and a returning person alike (ADR-051).
 * password: the second door, for whoever chose a password, and the only one for admins.
 * new-password: number → code + password; opened from «حساب» or from the password step.
 */
export type AuthStep = 'phone' | 'code' | 'password' | 'new-password' | 'new-password-code';
export type AuthEntry = 'phone' | 'new-password';

interface AuthModalProps {
  isOpen: boolean;
  /** Where the dialog opens; «حساب ← رمز ورود» goes straight to the new password. */
  entry?: AuthEntry;
  /** The signed-in account's number, when there is one. */
  initialPhone?: string;
  /** Sign-in stands before the season form (ADR-027 §7). */
  forSeason?: boolean;
  onClose: () => void;
  onAuthSuccess: (token: string, user: UserProfile, messageFa?: string) => void;
}

const CODE_LENGTH = 5;
const PASSWORD_MIN = 8;
const ERROR_ID = 'auth-error';

type ErrorField = 'phone' | 'code' | 'password' | null;

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose: close, ...flow }) => {
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<AuthStep>('phone');
  // Closed by hand: do not bring it back on the next opening of the app.
  const onClose = () => {
    clearPendingCode();
    close();
  };
  return (
    <Dialog open={isOpen} onClose={onClose} isBusy={busy} titleId="auth-title" descriptionId="auth-description" focusKey={step}>
      {/* Mounted only while open, so every opening starts clean. */}
      <AuthFlow {...flow} onClose={onClose} busy={busy} setBusy={setBusy} onStepShown={setStep} />
    </Dialog>
  );
};

type AuthFlowProps = Omit<AuthModalProps, 'isOpen'> & {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onStepShown: (step: AuthStep) => void;
};

const AuthFlow: React.FC<AuthFlowProps> = ({ entry = 'phone', initialPhone = '', forSeason = false, onClose, onAuthSuccess, busy, setBusy, onStepShown }) => {
  const [waiting] = useState(() => (entry === 'phone' ? readPendingCode() : null));
  const [step, setStep] = useState<AuthStep>(waiting ? 'code' : entry);
  const [phone, setPhone] = useState(waiting?.phone ?? initialPhone);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [resendAt, setResendAt] = useState(waiting?.resendAt ?? 0);
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; field: ErrorField }>({ message: '', field: null });

  React.useEffect(() => onStepShown(step), [step, onStepShown]);

  const clearError = () => setError({ message: '', field: null });
  const fail = (message: string, field: ErrorField = null) => {
    haptics.warningAlert();
    setError({ message, field });
  };
  const goTo = (next: AuthStep) => {
    clearError();
    setCode('');
    setPassword('');
    setDebugCode(null);
    setStep(next);
  };

  /** One request at a time; a refusal becomes the sentence under the fields. */
  const run = async (work: () => Promise<void>, field: ErrorField) => {
    if (busy) return;
    clearError();
    setBusy(true);
    try {
      await work();
    } catch (err) {
      const known = err instanceof AuthRequestError;
      fail(known ? err.message : 'انجام نشد؛ دوباره امتحان کن.', known && err.code !== 'NETWORK' ? field : null);
    } finally {
      setBusy(false);
    }
  };

  const finish = (data: any, messageFa?: string) => {
    haptics.standardDaySuccess();
    onAuthSuccess(data.token, profileFromServer(data.user), messageFa);
    onClose();
  };

  const requestCode = (forPassword: boolean) => {
    const target = phone.trim();
    if (!target) return fail('شمارهٔ موبایلت را بنویس.', 'phone');
    const next: AuthStep = forPassword ? 'new-password-code' : 'code';
    return run(async () => {
      let wait = 60;
      let life = 0;
      setDebugCode(null);
      try {
        const data = await postAuth(forPassword ? 'forgot-password' : 'code/request', { phoneNumber: target });
        wait = data.cooldownSeconds;
        life = data.expiresInSeconds;
        setCode(data.debugCode ?? '');
        setDebugCode(data.debugCode ?? null);
      } catch (err) {
        // Asked again within a minute: the code already sent still works, so go on to it.
        if (!(err instanceof AuthRequestError) || err.code !== 'COOLDOWN_ACTIVE') throw err;
        wait = err.retryAfterSeconds;
      }
      const now = Date.now();
      setResendAt(now + wait * 1000);
      if (!forPassword && life > 0) writePendingCode({ phone: target, expiresAt: now + life * 1000, resendAt: now + wait * 1000, forSeason });
      setStep(next);
    }, 'phone');
  };

  const verifyCode = (value: string) => {
    if (toEnglishDigits(value).trim().length !== CODE_LENGTH) return fail('کد پنج رقم دارد.', 'code');
    return run(async () => finish(await postAuth('code/verify', { phoneNumber: phone.trim(), code: value.trim() })), 'code');
  };

  const signInWithPassword = () => {
    if (!phone.trim()) return fail('شمارهٔ موبایلت را بنویس.', 'phone');
    if (!password) return fail('رمزت را بنویس.', 'password');
    return run(async () => finish(await postAuth('login', { phoneNumber: phone.trim(), password })), 'password');
  };

  const saveNewPassword = () => {
    if (toEnglishDigits(code).trim().length !== CODE_LENGTH) return fail('کد پنج رقم دارد.', 'code');
    if (password.length < PASSWORD_MIN) return fail('رمز باید دست‌کم ۸ نویسه باشد.', 'password');
    return run(
      async () => finish(
        await postAuth('reset-password', { phoneNumber: phone.trim(), code: code.trim(), newPassword: password }),
        'رمز تازه ثبت شد؛ دستگاه‌های دیگر از حساب خارج شدند.'
      ),
      'code'
    );
  };

  const quickLogin = (role: 'admin' | 'test_user') => run(async () => finish(await postAuth('quick-login', { role })), null);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 'phone') void requestCode(false);
    else if (step === 'code') void verifyCode(code);
    else if (step === 'password') void signInWithPassword();
    else if (step === 'new-password') void requestCode(true);
    else void saveNewPassword();
  };

  const errorId = error.message ? ERROR_ID : undefined;
  const atCode = step === 'code' || step === 'new-password-code';
  const settingPassword = step === 'new-password' || step === 'new-password-code';
  const sentTo = (
    <>{settingPassword && entry === 'phone' ? 'اگر این شماره حساب داشته باشد، ' : ''}کد به <bdi dir="ltr">{toPersianDigits(phone.trim())}</bdi> فرستاده شد. اگر چند پیامک آمد، آخری درست است.</>
  );
  const head = {
    phone: { title: 'ورود یا ساخت حساب', icon: <Smartphone aria-hidden="true" />, text: 'یک کد پیامک می‌شود. اگر حساب نداشته باشی، همان‌جا ساخته می‌شود.' },
    code: { title: 'کد پیامک‌شده', icon: <MessageSquare aria-hidden="true" />, text: sentTo },
    password: { title: 'ورود با رمز', icon: <KeyRound aria-hidden="true" />, text: 'اگر قبلاً برای حسابت رمز گذاشته‌ای.' },
    'new-password': { title: 'رمز تازه', icon: <KeyRound aria-hidden="true" />, text: 'رمز اختیاری است؛ برای وقتی که پیامک نمی‌رسد. اول شماره‌ات با یک کد تأیید می‌شود.' },
    'new-password-code': { title: 'رمز تازه', icon: <KeyRound aria-hidden="true" />, text: sentTo },
  }[step];
  const submitLabel = {
    phone: 'دریافت کد', code: 'ورود', password: 'ورود', 'new-password': 'دریافت کد', 'new-password-code': 'ثبت رمز',
  }[step];

  return (
    <div className="flex flex-col min-h-0" dir="rtl">
      <DialogHeader
        titleId="auth-title"
        title={head.title}
        icon={head.icon}
        descriptionId="auth-description"
        description={head.text}
        trailing={
          <Button variant="icon" type="button" onClick={onClose} disabled={busy} aria-label="بستن" title="بستن">
            <X className="w-5 h-5" aria-hidden="true" />
          </Button>
        }
      />
      <DialogBody>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {atCode ? null : (
            <PhoneField
              id="auth-phone"
              value={phone}
              onChange={setPhone}
              invalid={error.field === 'phone'}
              errorId={errorId}
              autoComplete={step === 'password' ? 'username' : 'tel'}
            />
          )}
          {atCode ? (
            <CodeField
              id="auth-code"
              value={code}
              onChange={(value) => {
                setCode(value);
                // Typed or filled in from the SMS: the fifth digit is the submit.
                if (step === 'code' && toEnglishDigits(value).trim().length === CODE_LENGTH) void verifyCode(value);
              }}
              invalid={error.field === 'code'}
              errorId={errorId}
              resendAt={resendAt}
              onResend={() => void requestCode(settingPassword)}
              busy={busy}
              debugCode={debugCode}
            />
          ) : null}
          {step === 'password' || step === 'new-password-code' ? (
            <PasswordField
              id="auth-password"
              label={settingPassword ? 'رمز تازه (دست‌کم ۸ نویسه)' : 'رمز'}
              autoComplete={settingPassword ? 'new-password' : 'current-password'}
              value={password}
              onChange={setPassword}
              invalid={error.field === 'password'}
              errorId={errorId}
            />
          ) : null}

          <AuthError id={ERROR_ID} message={error.message} />

          <Button variant="primary" type="submit" loading={busy} className="w-full">{submitLabel}</Button>

          <div className="flex flex-wrap items-center justify-center gap-x-4">
            {atCode ? (
              <Button variant="link" type="button" disabled={busy} onClick={() => { clearPendingCode(); goTo(settingPassword ? 'new-password' : 'phone'); }}>
                تغییر شماره
              </Button>
            ) : null}
            {step === 'phone' || step === 'code' ? (
              <Button variant="link" type="button" disabled={busy} onClick={() => goTo('password')}>ورود با رمز</Button>
            ) : null}
            {step === 'password' || (settingPassword && entry === 'phone') ? (
              <Button variant="link" type="button" disabled={busy} onClick={() => goTo('phone')}>ورود با کد</Button>
            ) : null}
            {step === 'password' ? (
              <Button variant="link" type="button" disabled={busy} onClick={() => goTo('new-password')}>رمز تازه</Button>
            ) : null}
          </div>
        </form>
        {import.meta.env.DEV && step === 'phone' ? <AuthDevPanel busy={busy} onQuickLogin={(role) => void quickLogin(role)} /> : null}
      </DialogBody>
    </div>
  );
};
