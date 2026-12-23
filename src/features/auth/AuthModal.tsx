import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { backdropMotion, dialogMotion } from '../../shared/motion/presets';
import { useTriggerOrigin } from '../../shared/motion/useTriggerOrigin';
import { UserProfile } from '../../../shared/types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { haptics } from '../../utils/haptics';
import { useBodyScrollLock } from '../../shared/hooks/useBodyScrollLock';
import { useModalAccessibility } from '../../shared/hooks/useModalAccessibility';
import { handleTabListKeyDown, AuthTab } from '../../app/routing/authTabNavigation';
import { 
  ShieldCheck, 
  Mail, 
  KeyRound, 
  Crown, 
  X, 
  CheckCircle2, 
  AlertCircle,
  ArrowRight,
  Lock,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
  RotateCcw
} from 'lucide-react';
import { BushidoLogo } from '../../shared/components/brand/BushidoLogo';
import { AuthLoginPanel } from './components/AuthLoginPanel';
import { AuthRegisterPanel } from './components/AuthRegisterPanel';
import { AuthForgotPanel } from './components/AuthForgotPanel';
import { AuthSecretDevPanel } from './components/AuthSecretDevPanel';

import { Button, OptionButton } from '../../design-system';
import { passFieldsFromServer } from '../../../shared/offer/entitlement';
interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (token: string, user: UserProfile) => void;
}

type AuthErrorField = 'phone' | 'password' | 'otp' | 'newPassword' | null;

const getReadableAuthErrorMessage = (err: any, fallbackMessage: string): string => {
  const rawMsg = err?.message || '';
  if (/failed to fetch|networkerror|network error|offline|timeout|abort/i.test(rawMsg)) {
    return 'ارتباط با سرور برقرار نشد؛ لطفاً اتصال اینترنت خود را بررسی کرده و مجدداً تلاش فرمایید.';
  }
  return rawMsg || fallbackMessage;
};

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess
}) => {
  useBodyScrollLock(isOpen);

  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  
  // Phone-First form fields
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Two-step Registration state
  const [registerStep, setRegisterStep] = useState<'request' | 'verify'>('request');

  // Forgot password OTP fields
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [debugOtp, setDebugOtp] = useState<string | null>(null);

  // Resend cooldown timer in seconds
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  // Status state
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [errorField, setErrorField] = useState<AuthErrorField>(null);
  const [successMessage, setSuccessMessage] = useState('');

  // Hidden secret dev/admin mode state (hidden from public users)
  // Dev-only quick-login panel: visible in local development builds, never in a deployed build
  // (no hidden gesture; owner-decisions row 21). The server also refuses quick login outside dev
  // unless explicitly enabled.
  const [showSecretDev, setShowSecretDev] = useState<boolean>(Boolean(import.meta.env.DEV));

  const switchTab = (newTab: AuthTab) => {
    setActiveTab(newTab);
    if (newTab === 'register') setRegisterStep('request');
    if (newTab === 'forgot') setForgotStep('request');
    setErrorMessage('');
    setErrorField(null);
    setSuccessMessage('');
    setTimeout(() => {
      document.getElementById(`auth-tab-${newTab}`)?.focus();
    }, 0);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent) => {
    const nextTab = handleTabListKeyDown(e.key, activeTab, true);
    if (nextTab) {
      e.preventDefault();
      switchTab(nextTab);
    }
  };

  const shouldReduceMotion = useReducedMotion();
  const { containerRef, handleBackdropClick, stopDialogPropagation } = useModalAccessibility<HTMLDivElement>({
    isOpen,
    onClose,
    isBusy: isLoading,
    focusKey: `${activeTab}-${registerStep}-${forgotStep}`
  });
  // ADR-030 §5: grow from the control that opened the dialog.
  useTriggerOrigin(true, containerRef);

  // Cooldown countdown interval
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage('');
      setErrorField(null);
      setSuccessMessage('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // 1. Phone-First Direct Login Handler
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setErrorField(null);
    setSuccessMessage('');

    const cleanPhone = phoneNumber.trim();
    if (!cleanPhone) {
      setErrorMessage('لطفاً شماره موبایل خود را وارد نمایید.');
      setErrorField('phone');
      haptics.warningAlert();
      return;
    }

    if (!password) {
      setErrorMessage('لطفاً رمز عبور خود را وارد نمایید.');
      setErrorField('password');
      haptics.warningAlert();
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: cleanPhone, password })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.messageFa || data.error || 'ورود به سامانه با خطا مواجه شد.');
      }

      const userProfile: UserProfile = {
        id: data.user.id,
        name: data.user.name || 'کاربر',
        email: data.user.email || undefined,
        phoneNumber: data.user.phoneNumber || undefined,
        isAdmin: Boolean(data.user.isAdmin),
        ...passFieldsFromServer(data.user),
        paymentRefId: data.user.paymentRefId
      };

      haptics.standardDaySuccess();
      onAuthSuccess(data.token, userProfile);
      onClose();
    } catch (err: any) {
      haptics.warningAlert();
      setErrorMessage(getReadableAuthErrorMessage(err, 'ورود به حساب کاربری انجام نشد؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش فرمایید.'));
      setErrorField(null);
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Phone-First Registration: Step 1 - Request OTP
  const handleRegisterRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setErrorField(null);
    setSuccessMessage('');
    setDebugOtp(null);

    const cleanPhone = phoneNumber.trim();
    if (!cleanPhone) {
      setErrorMessage('لطفاً شماره موبایل خود را وارد نمایید.');
      setErrorField('phone');
      haptics.warningAlert();
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/register/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: cleanPhone })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.retryAfterSeconds) {
          setResendCooldown(data.retryAfterSeconds);
        }
        throw new Error(data.messageFa || data.error || 'ارسال کد تایید پیامکی با خطا مواجه شد.');
      }

      setSuccessMessage(data.messageFa || 'کد تایید ۵ رقمی برای شماره شما ارسال شد.');
      setResendCooldown(data.cooldownSeconds || 60);
      if (data.debugCode) {
        setDebugOtp(data.debugCode);
        setOtpCode(data.debugCode);
      }
      setRegisterStep('verify');
    } catch (err: any) {
      haptics.warningAlert();
      setErrorMessage(getReadableAuthErrorMessage(err, 'ارسال کد تایید پیامکی انجام نشد؛ لطفاً اتصال اینترنت را بررسی کرده و مجدداً تلاش نمایید.'));
      setErrorField(null);
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Phone-First Registration: Step 2 - Verify OTP & Set Password
  const handleRegisterVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setErrorField(null);
    setSuccessMessage('');

    if (!otpCode.trim()) {
      setErrorMessage('لطفاً کد تایید ۵ رقمی پیامک‌شده را وارد نمایید.');
      setErrorField('otp');
      haptics.warningAlert();
      return;
    }

    if (!password || password.length < 8) {
      setErrorMessage('رمز عبور باید حداقل دارای ۸ نویسه (کاراکتر) باشد.');
      setErrorField('password');
      haptics.warningAlert();
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/register/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: phoneNumber.trim(),
          code: otpCode.trim(),
          password,
          name: name.trim() || undefined
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.messageFa || data.error || 'ثبت‌نام با خطا مواجه شد.');
      }

      const userProfile: UserProfile = {
        id: data.user.id,
        name: data.user.name || 'کاربر',
        email: data.user.email || undefined,
        phoneNumber: data.user.phoneNumber || undefined,
        isAdmin: Boolean(data.user.isAdmin),
        ...passFieldsFromServer(data.user),
        paymentRefId: data.user.paymentRefId
      };

      haptics.standardDaySuccess();
      onAuthSuccess(data.token, userProfile);
      onClose();
    } catch (err: any) {
      haptics.warningAlert();
      setErrorMessage(getReadableAuthErrorMessage(err, 'ثبت‌نام انجام نشد؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره امتحان کنید.'));
      setErrorField(null);
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Password Recovery: Step 1 - Request OTP
  const handleForgotRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setErrorField(null);
    setSuccessMessage('');
    setDebugOtp(null);

    const cleanPhone = phoneNumber.trim();
    if (!cleanPhone) {
      setErrorMessage('لطفاً شماره موبایل خود را وارد نمایید.');
      setErrorField('phone');
      haptics.warningAlert();
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: cleanPhone })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.retryAfterSeconds) {
          setResendCooldown(data.retryAfterSeconds);
        }
        throw new Error(data.messageFa || data.error || 'ارسال کد بازیابی با خطا مواجه شد.');
      }

      setSuccessMessage(data.messageFa || 'کد تایید بازیابی رمز عبور ارسال شد.');
      setResendCooldown(data.cooldownSeconds || 60);
      if (data.debugCode) {
        setDebugOtp(data.debugCode);
        setOtpCode(data.debugCode);
      }
      setForgotStep('reset');
    } catch (err: any) {
      haptics.warningAlert();
      setErrorMessage(getReadableAuthErrorMessage(err, 'ارسال کد بازیابی انجام نشد؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش نمایید.'));
      setErrorField(null);
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Password Recovery: Step 2 - Reset with OTP
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setErrorField(null);

    if (!otpCode.trim()) {
      setErrorMessage('لطفاً کد تایید ۵ رقمی را وارد نمایید.');
      setErrorField('otp');
      haptics.warningAlert();
      return;
    }

    if (!newPassword || newPassword.length < 8) {
      setErrorMessage('رمز عبور جدید باید حداقل دارای ۸ نویسه باشد.');
      setErrorField('newPassword');
      haptics.warningAlert();
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: phoneNumber.trim(),
          code: otpCode.trim(),
          newPassword
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.messageFa || data.error || 'بازنشانی رمز عبور با خطا مواجه شد.');
      }

      const userProfile: UserProfile = {
        id: data.user.id,
        name: data.user.name || 'کاربر',
        email: data.user.email || undefined,
        phoneNumber: data.user.phoneNumber || undefined,
        isAdmin: Boolean(data.user.isAdmin),
        ...passFieldsFromServer(data.user),
        paymentRefId: data.user.paymentRefId
      };

      haptics.standardDaySuccess();
      onAuthSuccess(data.token, userProfile);
      onClose();
    } catch (err: any) {
      haptics.warningAlert();
      setErrorMessage(getReadableAuthErrorMessage(err, 'تغییر رمز عبور انجام نشد؛ لطفاً اتصال اینترنت را بررسی کرده و مجدداً تلاش فرمایید.'));
      setErrorField(null);
    } finally {
      setIsLoading(false);
    }
  };

  // Quick Login for Dev/Admin
  const handleQuickLogin = async (role: 'admin' | 'test_user') => {
    setIsLoading(true);
    setErrorMessage('');
    setErrorField(null);
    try {
      const res = await fetch('/api/auth/quick-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role })
      });

      const data = await res.json();
      if (res.ok && data.user && data.token) {
        const userProfile: UserProfile = {
          id: data.user.id,
          name: data.user.name || (role === 'admin' ? 'مدیر' : 'کاربر آزمایشی'),
          email: data.user.email,
          phoneNumber: data.user.phoneNumber,
          isAdmin: Boolean(data.user.isAdmin),
          ...passFieldsFromServer(data.user),
          paymentRefId: data.user.paymentRefId
        };

        onAuthSuccess(data.token, userProfile);
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(getReadableAuthErrorMessage(err, 'ورود سریع به حساب انجام نشد؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.'));
      setErrorField(null);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div 
      {...backdropMotion(Boolean(shouldReduceMotion))}
      className="fixed inset-0 layer-dialog surface-backdrop-modal backdrop-blur-md flex flex-col items-start sm:items-center justify-start sm:justify-center p-3 sm:p-4 pt-safe overscroll-contain overflow-y-auto modal-overlay-resilient" 
      dir="rtl"
      onClick={handleBackdropClick}
    >
      <motion.div 
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        aria-describedby="auth-description"
        aria-busy={isLoading}
        tabIndex={-1}
        {...dialogMotion(Boolean(shouldReduceMotion))}
        className="ds-panel w-full max-w-md overflow-hidden flex flex-col modal-dialog-resilient my-auto focus-container"
        onClick={stopDialogPropagation}
      >
        {/* Header */}
        <div className="ds-panel-header">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-10 h-10 radius-control surface-z2 border-standard inline-flex items-center justify-center gap-0 leading-none shadow-raised shrink-0"
              aria-hidden="true"
            >
              <BushidoLogo variant="mark-white" size={22} decorative />
            </span>
            <div className="min-w-0">
              <h2 id="auth-title" className="ds-section-title">
                ورود یا ساخت حساب
              </h2>
              <p id="auth-description" className="text-xs text-role-secondary leading-relaxed text-start">
                احراز هویت پیامکی امن، ورود با شماره موبایل و رمز عبور
              </p>
            </div>
          </div>
          <Button variant="icon"
            type="button"
            onClick={onClose}
            className="shrink-0"
            title="بستن"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Navigation Tabs */}
        <div role="tablist" aria-label="شیوه‌های احراز هویت" className="ds-panel-tabs">
          <OptionButton layout="tab"
            id="auth-tab-login"
            type="button"
            role="tab"
            aria-selected={activeTab === 'login'}
            aria-controls="auth-panel-login"
            tabIndex={activeTab === 'login' ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => switchTab('login')}
            className="flex-1"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>ورود با شماره</span>
          </OptionButton>

          <OptionButton layout="tab"
            id="auth-tab-register"
            type="button"
            role="tab"
            aria-selected={activeTab === 'register'}
            aria-controls="auth-panel-register"
            tabIndex={activeTab === 'register' ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => switchTab('register')}
            className="flex-1"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>ثبت‌نام پیامکی</span>
          </OptionButton>

          <OptionButton layout="tab"
            id="auth-tab-forgot"
            type="button"
            role="tab"
            aria-selected={activeTab === 'forgot'}
            aria-controls="auth-panel-forgot"
            tabIndex={activeTab === 'forgot' ? 0 : -1}
            onKeyDown={handleTabKeyDown}
            onClick={() => switchTab('forgot')}
            className="flex-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>بازیابی رمز</span>
          </OptionButton>
        </div>

        {/* Scrollable Content Body */}
        <div className="ds-panel-body flex-1">
          {/* Auth forms by tab. The signed-in account lives only in «حساب» (ADR-048). */}
          <div className="space-y-4">
            {/* TAB 1: PHONE-FIRST LOGIN */}
            {activeTab === 'login' && (
              <AuthLoginPanel
                phoneNumber={phoneNumber}
                setPhoneNumber={setPhoneNumber}
                password={password}
                setPassword={setPassword}
                showPassword={showPassword}
                setShowPassword={setShowPassword}
                errorField={errorField}
                errorMessage={errorMessage}
                isLoading={isLoading}
                handleLogin={handleLogin}
                switchTab={switchTab}
                setForgotStep={setForgotStep}
                setRegisterStep={setRegisterStep}
              />
            )}

            {/* TAB 2: PHONE-FIRST REGISTER (TWO-STEP: REQUEST OTP -> VERIFY & SET PASSWORD) */}
            {activeTab === 'register' && (
              <AuthRegisterPanel
                registerStep={registerStep}
                setRegisterStep={setRegisterStep}
                phoneNumber={phoneNumber}
                setPhoneNumber={setPhoneNumber}
                name={name}
                setName={setName}
                otpCode={otpCode}
                setOtpCode={setOtpCode}
                password={password}
                setPassword={setPassword}
                showPassword={showPassword}
                setShowPassword={setShowPassword}
                errorField={errorField}
                errorMessage={errorMessage}
                setErrorField={setErrorField}
                setErrorMessage={setErrorMessage}
                isLoading={isLoading}
                resendCooldown={resendCooldown}
                debugOtp={debugOtp}
                handleRegisterRequestOtp={handleRegisterRequestOtp}
                handleRegisterVerifyOtp={handleRegisterVerifyOtp}
                switchTab={switchTab}
              />
            )}

            {/* TAB 3: FORGOT PASSWORD (OTP-BASED RECOVERY) */}
            {activeTab === 'forgot' && (
              <AuthForgotPanel
                forgotStep={forgotStep}
                setForgotStep={setForgotStep}
                phoneNumber={phoneNumber}
                setPhoneNumber={setPhoneNumber}
                otpCode={otpCode}
                setOtpCode={setOtpCode}
                newPassword={newPassword}
                setNewPassword={setNewPassword}
                showNewPassword={showNewPassword}
                setShowNewPassword={setShowNewPassword}
                errorField={errorField}
                errorMessage={errorMessage}
                setErrorField={setErrorField}
                setErrorMessage={setErrorMessage}
                isLoading={isLoading}
                resendCooldown={resendCooldown}
                debugOtp={debugOtp}
                handleForgotRequestOtp={handleForgotRequestOtp}
                handleResetPassword={handleResetPassword}
                switchTab={switchTab}
              />
            )}

            {/* Secret Admin/Dev Mode: Only visible if unlocked via 5-click easter egg & passcode */}
            {showSecretDev && (
              <AuthSecretDevPanel
                isLoading={isLoading}
                handleQuickLogin={handleQuickLogin}
                setShowSecretDev={setShowSecretDev}
              />
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
