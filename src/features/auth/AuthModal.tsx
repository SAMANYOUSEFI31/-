import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { UserProfile } from '../../types';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { haptics } from '../../utils/haptics';
import { useBodyScrollLock } from '../../shared/hooks/useBodyScrollLock';
import { useModalAccessibility } from '../../shared/hooks/useModalAccessibility';
import { handleTabListKeyDown, AuthTab } from '../../app/routing/authTabNavigation';
import { 
  ShieldCheck, 
  Mail, 
  KeyRound, 
  User, 
  LogOut, 
  Crown, 
  X, 
  CheckCircle2, 
  AlertCircle,
  ArrowRight,
  Database,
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

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onLogout: () => void;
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
  currentUser,
  onAuthSuccess,
  onLogout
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
  const [showSecretDev, setShowSecretDev] = useState(false);
  const secretClickCountRef = useRef(0);
  const secretTimerRef = useRef<NodeJS.Timeout | null>(null);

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
      try {
        const isSecretUnlocked = localStorage.getItem('bushido_secret_dev_mode') === 'true';
        setShowSecretDev(isSecretUnlocked);
      } catch {
        setShowSecretDev(false);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSecretIconClick = () => {
    secretClickCountRef.current += 1;
    if (secretTimerRef.current) clearTimeout(secretTimerRef.current);

    if (secretClickCountRef.current >= 5) {
      secretClickCountRef.current = 0;
      const nextVal = !showSecretDev;
      setShowSecretDev(nextVal);
      try {
        localStorage.setItem('bushido_secret_dev_mode', nextVal.toString());
      } catch {}
      return;
    }

    secretTimerRef.current = setTimeout(() => {
      secretClickCountRef.current = 0;
    }, 2000);
  };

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
        name: data.user.name || 'سامورایی دیسیپلین',
        email: data.user.email || undefined,
        phoneNumber: data.user.phoneNumber || undefined,
        tier: data.user.tier || (data.user.isVip ? 'vip_samurai' : 'free'),
        isVip: Boolean(data.user.isVip),
        isAdmin: Boolean(data.user.isAdmin),
        vipSince: data.user.vipSince,
        vipExpiresAt: data.user.vipExpiresAt,
        paymentRefId: data.user.paymentRefId,
        activeCycleLimit: data.user.isVip ? 999 : 1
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
        name: data.user.name || 'سامورایی دیسیپلین',
        email: data.user.email || undefined,
        phoneNumber: data.user.phoneNumber || undefined,
        tier: data.user.tier || (data.user.isVip ? 'vip_samurai' : 'free'),
        isVip: Boolean(data.user.isVip),
        isAdmin: Boolean(data.user.isAdmin),
        vipSince: data.user.vipSince,
        vipExpiresAt: data.user.vipExpiresAt,
        paymentRefId: data.user.paymentRefId,
        activeCycleLimit: data.user.isVip ? 999 : 1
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
        name: data.user.name || 'سامورایی دیسیپلین',
        email: data.user.email || undefined,
        phoneNumber: data.user.phoneNumber || undefined,
        tier: data.user.tier || (data.user.isVip ? 'vip_samurai' : 'free'),
        isVip: Boolean(data.user.isVip),
        isAdmin: Boolean(data.user.isAdmin),
        vipSince: data.user.vipSince,
        vipExpiresAt: data.user.vipExpiresAt,
        paymentRefId: data.user.paymentRefId,
        activeCycleLimit: data.user.isVip ? 999 : 1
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
          name: data.user.name || (role === 'admin' ? 'فرمانده ارشد سامورایی (مدیر ارشد)' : 'کاربر آزمایشی'),
          email: data.user.email,
          phoneNumber: data.user.phoneNumber,
          tier: data.user.tier || (data.user.isVip ? 'vip_samurai' : 'free'),
          isVip: Boolean(data.user.isVip),
          isAdmin: Boolean(data.user.isAdmin),
          vipSince: data.user.vipSince,
          vipExpiresAt: data.user.vipExpiresAt,
          paymentRefId: data.user.paymentRefId,
          activeCycleLimit: data.user.isVip ? 999 : 1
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
    <div 
      className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-md flex flex-col items-start sm:items-center justify-start sm:justify-center p-3 sm:p-4 pt-safe overscroll-contain overflow-y-auto modal-overlay-resilient" 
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
        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: shouldReduceMotion ? 'linear' : [0.16, 1, 0.3, 1] }}
        className="surface-z3 border-standard radius-modal w-full max-w-md shadow-subtle overflow-hidden flex flex-col modal-dialog-resilient my-auto focus:outline-none"
        onClick={stopDialogPropagation}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-standard flex items-center justify-between surface-z3 shrink-0">
          <div className="flex items-center gap-3">
            {/* 5-click easter egg on KeyRound icon for developer bypass */}
            <button
              type="button"
              onClick={handleSecretIconClick}
              className="w-10 h-10 radius-component surface-z2 border-standard inline-flex items-center justify-center gap-0 leading-none shadow-subtle active:scale-90 motion-reduce:transform-none transition-colors cursor-pointer focus-ring-tactical shrink-0"
              title="ورود سامورایی"
              aria-label="نشان بوشیدو"
            >
              <BushidoLogo variant="mark-white" size={22} decorative />
            </button>
            <div className="min-w-0">
              <h2 id="auth-title" className="text-sm sm:text-base font-black text-role-primary truncate">
                {currentUser?.id ? 'پروفایل و حساب کاربری' : 'مرام‌نامه رزمندگان بوشیدو'}
              </h2>
              <p id="auth-description" className="text-micro text-role-secondary leading-relaxed text-right">
                احراز هویت پیامکی امن، ورود با شماره موبایل و رمز عبور
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-contract-ghost w-11 h-11 min-w-[44px] min-h-[44px] radius-component flex items-center justify-center shrink-0 touch-manipulation focus-ring-tactical"
            title="بستن"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs (Only when not logged in) */}
        {!currentUser?.id && (
          <div role="tablist" aria-label="شیوه‌های احراز هویت" className="px-5 sm:px-6 pt-4 pb-2 surface-z2 border-b border-standard flex gap-2">
            <button
              id="auth-tab-login"
              type="button"
              role="tab"
              aria-selected={activeTab === 'login'}
              aria-controls="auth-panel-login"
              tabIndex={activeTab === 'login' ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => switchTab('login')}
              className={`flex-1 min-h-[44px] py-2 radius-component text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap focus-ring-tactical touch-manipulation ${
                activeTab === 'login'
                  ? 'btn-contract-mastery shadow-subtle'
                  : 'btn-contract-secondary'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>ورود با شماره</span>
            </button>

            <button
              id="auth-tab-register"
              type="button"
              role="tab"
              aria-selected={activeTab === 'register'}
              aria-controls="auth-panel-register"
              tabIndex={activeTab === 'register' ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => switchTab('register')}
              className={`flex-1 min-h-[44px] py-2 radius-component text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap focus-ring-tactical touch-manipulation ${
                activeTab === 'register'
                  ? 'btn-contract-mastery shadow-subtle'
                  : 'btn-contract-secondary'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>ثبت‌نام پیامکی</span>
            </button>

            <button
              id="auth-tab-forgot"
              type="button"
              role="tab"
              aria-selected={activeTab === 'forgot'}
              aria-controls="auth-panel-forgot"
              tabIndex={activeTab === 'forgot' ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => switchTab('forgot')}
              className={`flex-1 min-h-[44px] py-2 radius-component text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap focus-ring-tactical touch-manipulation ${
                activeTab === 'forgot'
                  ? 'btn-contract-mastery shadow-subtle'
                  : 'btn-contract-secondary'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازیابی رمز</span>
            </button>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {currentUser?.id ? (
            /* Logged in state */
            <div className="space-y-5">
              <div className="surface-z2 border-standard radius-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 radius-component surface-z3 flex items-center justify-center text-amber font-bold">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-role-primary">{currentUser.name}</div>
                      <div className="text-xs text-role-secondary font-mono" dir="ltr">
                        {currentUser.phoneNumber ? toPersianDigits(currentUser.phoneNumber) : (currentUser.email || `شناسه: ${toPersianDigits(currentUser.id.slice(0, 8))}`)}
                      </div>
                    </div>
                  </div>

                  {currentUser.isVip ? (
                    <span className="bg-amber-subtle text-amber text-micro font-black px-2.5 py-1 radius-component flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 text-amber" />
                      VIP
                    </span>
                  ) : (
                    <span className="surface-z3 text-role-secondary text-micro px-2.5 py-1 radius-control">
                      رایگان
                    </span>
                  )}
                </div>

                <div className="pt-2 border-t border-subtle grid grid-cols-2 gap-2 text-xs">
                  <div className="surface-z3 radius-component p-2.5 text-center">
                    <span className="text-micro text-role-muted block mb-0.5">وضعیت پایگاه داده</span>
                    <span className="text-emerald font-bold flex items-center justify-center gap-1">
                      <Database className="w-3.5 h-3.5 text-emerald" />
                      دیتابیس ابری
                    </span>
                  </div>
                  <div className="surface-z3 radius-component p-2.5 text-center">
                    <span className="text-micro text-role-muted block mb-0.5">سطح دسترسی</span>
                    <span className="text-amber font-bold">
                      {currentUser.isAdmin ? 'فرمانده ارشد (مدیر)' : (currentUser.isVip ? 'سامورایی ویژه VIP' : 'کاربر عادی')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onLogout}
                  className="btn-contract-secondary w-full min-h-[44px] font-bold text-sm py-3 radius-card flex items-center justify-center gap-2 whitespace-nowrap focus-ring-tactical"
                >
                  <LogOut className="w-4 h-4 text-role-muted" />
                  <span>خروج از حساب کاربری</span>
                </button>
              </div>
            </div>
          ) : (
            /* Auth Forms by Tab */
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
          )}
        </div>
      </motion.div>
    </div>
  );
};
