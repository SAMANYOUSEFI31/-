import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { Button, TextField } from '../../../design-system';

const LABEL = 'block text-xs font-bold text-role-secondary mb-2';

interface FieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  /** Id of the error line, when one is shown. */
  errorId?: string;
}

export const PhoneField: React.FC<FieldProps & { autoComplete?: string }> = ({ id, value, onChange, invalid, errorId, autoComplete = 'tel' }) => (
  <div>
    <label htmlFor={id} className={LABEL}>شمارهٔ موبایل</label>
    <TextField
      id={id}
      type="tel"
      inputMode="tel"
      autoComplete={autoComplete}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="۰۹۱۲۳۴۵۶۷۸۹"
      aria-required="true"
      aria-invalid={invalid}
      aria-describedby={errorId}
      className="text-start font-mono"
      dir="ltr"
    />
  </div>
);

export const PasswordField: React.FC<FieldProps & { label: string; autoComplete: 'current-password' | 'new-password' }> = ({
  id, value, onChange, invalid, errorId, label, autoComplete,
}) => {
  const [shown, setShown] = useState(false);
  const toggleLabel = shown ? 'پنهان کردن رمز' : 'نمایش رمز';
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <div className="relative" dir="ltr">
        <TextField
          id={id}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid}
          aria-describedby={errorId}
          className="ps-11"
          dir="ltr"
        />
        <Button
          variant="icon"
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-pressed={shown}
          className="absolute start-0 top-1/2 -translate-y-1/2"
        >
          {shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
};

/** Whole seconds until `at`, counted from the clock so a page left in the background stays right. */
function useSecondsUntil(at: number): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  useEffect(() => {
    setNow(Date.now());
    if (at <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (at <= Date.now()) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [at]);
  return left;
}

/** The five-digit code: numeric keyboard, and the phone offers the code out of the SMS itself. */
export const CodeField: React.FC<FieldProps & { resendAt: number; onResend: () => void; busy: boolean; debugCode: string | null }> = ({
  id, value, onChange, invalid, errorId, resendAt, onResend, busy, debugCode,
}) => {
  const seconds = useSecondsUntil(resendAt);
  return (
    <div>
      <div className="flex items-center justify-between mb-2 min-h-11">
        <label htmlFor={id} className="block text-xs font-bold text-role-secondary">کد ۵ رقمی</label>
        {seconds > 0 ? (
          <span className="text-xs text-role-muted">ارسال دوباره تا {toPersianDigits(seconds)} ثانیه</span>
        ) : (
          <Button variant="link" type="button" onClick={onResend} disabled={busy}>ارسال دوباره</Button>
        )}
      </div>
      <TextField
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={5}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-required="true"
        aria-invalid={invalid}
        aria-describedby={errorId}
        className="text-center font-mono"
        dir="ltr"
      />
      {debugCode ? (
        <p className="text-xs text-role-muted mt-2 text-start">محیط آزمایشی، کد: {toPersianDigits(debugCode)}</p>
      ) : null}
    </div>
  );
};

export const AuthError: React.FC<{ id: string; message: string }> = ({ id, message }) =>
  message ? (
    <div id={id} role="alert" className="ds-form-error">
      <AlertCircle className="w-4 h-4 shrink-0 text-danger" aria-hidden="true" />
      <span>{toPersianDigits(message)}</span>
    </div>
  ) : null;
