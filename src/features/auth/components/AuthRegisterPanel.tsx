import React from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import type { AuthTab } from '../../../app/routing/authTabNavigation';

export interface AuthRegisterPanelProps {
  registerStep: 'request' | 'verify';
  setRegisterStep: (step: 'request' | 'verify') => void;
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  name: string;
  setName: (v: string) => void;
  otpCode: string;
  setOtpCode: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean) => void;
  errorField: string | null;
  errorMessage: string | null;
  setErrorField: (v: any) => void;
  setErrorMessage: (v: string | null) => void;
  isLoading: boolean;
  resendCooldown: number;
  debugOtp?: string | null;
  handleRegisterRequestOtp: (e?: React.FormEvent) => void;
  handleRegisterVerifyOtp: (e: React.FormEvent) => void;
  switchTab: (tab: AuthTab) => void;
}

export const AuthRegisterPanel: React.FC<AuthRegisterPanelProps> = ({
  registerStep,
  setRegisterStep,
  phoneNumber,
  setPhoneNumber,
  name,
  setName,
  otpCode,
  setOtpCode,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  errorField,
  errorMessage,
  setErrorField,
  setErrorMessage,
  isLoading,
  resendCooldown,
  debugOtp,
  handleRegisterRequestOtp,
  handleRegisterVerifyOtp,
  switchTab,
}) => (
                <div role="tabpanel" id="auth-panel-register" aria-labelledby="auth-tab-register">
                  {registerStep === 'request' ? (
                    <form onSubmit={handleRegisterRequestOtp} className="space-y-4">
                      <div>
                        <label htmlFor="auth-register-phone" className="block text-xs font-bold text-role-secondary mb-1.5">
                          شماره موبایل (جهت دریافت کد تایید)
                        </label>
                        <input
                          id="auth-register-phone"
                          type="tel"
                          autoComplete="tel"
                          value={phoneNumber}
                          onChange={e => setPhoneNumber(e.target.value)}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          aria-invalid={errorField === 'phone'}
                          aria-describedby={errorMessage ? "auth-register-error" : undefined}
                          className="w-full surface-z2 border-standard radius-container px-4 py-3 text-sm text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition tracking-wider text-left font-mono"
                          dir="ltr"
                          autoFocus
                        />
                        <p className="text-xs text-role-muted mt-1 leading-relaxed">
                          مالکیت شماره از طریق کد پیامکی ۵ رقمی راستی‌آزمایی خواهد شد.
                        </p>
                      </div>

                      <div>
                        <label htmlFor="auth-register-name" className="block text-xs font-bold text-role-secondary mb-1.5">
                          نام یا لقب سامورایی (اختیاری)
                        </label>
                        <input
                          id="auth-register-name"
                          type="text"
                          value={name}
                          onChange={e => setName(e.target.value)}
                          placeholder="مثال: سهراب یا نام شما"
                          className="w-full surface-z2 border-standard radius-container px-4 py-3 text-sm text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                        />
                      </div>

                      {errorMessage && (
                        <div id="auth-register-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isLoading}
                        className="btn-contract-mastery w-full min-h-11 font-bold text-sm py-3.5 radius-container shadow-raised flex items-center justify-center gap-2 whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                      >
                        {isLoading ? (
                          <span className="w-5 h-5 border-2 border-current border-t-transparent radius-pill animate-spin motion-reduce:animate-none"></span>
                        ) : (
                          <>
                            <span>دریافت کد تایید پیامکی</span>
                            <ArrowRight className="w-4 h-4 rotate-180" />
                          </>
                        )}
                      </button>

                      <div className="text-center pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            switchTab('login');
                          }}
                          className="text-xs text-role-secondary hover:text-reward transition-colors cursor-pointer"
                        >
                          قبلاً ثبت‌نام کرده‌اید؟ <span className="font-bold text-reward underline">وارد شوید</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleRegisterVerifyOtp} className="space-y-4">
                      <div role="status" aria-live="polite" className="bg-reward-subtle border border-reward-subtle radius-container p-3.5 text-xs text-reward">
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-reward shrink-0" />
                            <span className="font-bold">ارسال کد تایید به شماره:</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRegisterStep('request');
                              setErrorMessage('');
                              setErrorField(null);
                            }}
                            className="text-xs text-reward underline hover:brightness-110 cursor-pointer whitespace-nowrap"
                          >
                            تغییر شماره
                          </button>
                        </div>
                        <span className="font-mono text-reward block text-left" dir="ltr">
                          {toPersianDigits(phoneNumber)}
                        </span>
                        {debugOtp && (
                          <div className="mt-2 pt-2 border-t border-reward-subtle flex items-center justify-between text-xs">
                            <span className="text-reward">کد تایید پیامکی (محیط آزمایشی):</span>
                            <span className="font-mono font-bold text-reward surface-z2 px-2 py-0.5 radius-control-sm">
                              {toPersianDigits(debugOtp)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="auth-register-otp" className="block text-xs font-bold text-role-secondary">
                            کد تایید ۵ رقمی
                          </label>
                          {resendCooldown > 0 ? (
                            <span role="status" aria-live="polite" className="text-xs text-role-muted font-mono">
                              ارسال مجدد تا {toPersianDigits(resendCooldown)} ثانیه
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRegisterRequestOtp()}
                              disabled={isLoading}
                              className="text-xs text-reward hover:underline cursor-pointer whitespace-nowrap"
                            >
                              ارسال مجدد کد
                            </button>
                          )}
                        </div>
                        <input
                          id="auth-register-otp"
                          type="text"
                          maxLength={6}
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value)}
                          placeholder="_____ "
                          aria-invalid={errorField === 'otp'}
                          aria-describedby={errorMessage ? "auth-register-verify-error" : undefined}
                          className="w-full surface-z2 border-standard radius-container px-4 py-3 text-center text-lg tracking-[0.4em] font-mono text-reward placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                          dir="ltr"
                          autoFocus
                        />
                      </div>

                      <div>
                        <label htmlFor="auth-register-password" className="block text-xs font-bold text-role-secondary mb-1.5">
                          تعیین رمز عبور (حداقل ۸ نویسه)
                        </label>
                        <div className="relative">
                          <input
                            id="auth-register-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder="رمز عبور دلخواه خود را تعیین کنید"
                            aria-invalid={errorField === 'password'}
                            aria-describedby={errorMessage ? "auth-register-verify-error" : undefined}
                            className="w-full surface-z2 border-standard radius-container pl-11 pr-4 py-3 text-sm text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                            dir="ltr"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            title={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            aria-pressed={showPassword}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-role-muted hover:text-role-primary transition p-1"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {errorMessage && (
                        <div id="auth-register-verify-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRegisterStep('request');
                            setErrorField(null);
                            setErrorMessage('');
                          }}
                          className="btn-contract-secondary w-1/3 min-h-11 text-xs font-bold py-3.5 radius-container whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                        >
                          تغییر شماره
                        </button>
                        <button
                          type="submit"
                          disabled={isLoading}
                          className="btn-contract-mastery w-2/3 min-h-11 font-bold text-sm py-3.5 radius-container shadow-raised flex items-center justify-center gap-2 whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                        >
                          {isLoading ? (
                            <span className="w-5 h-5 border-2 border-current border-t-transparent radius-pill animate-spin motion-reduce:animate-none"></span>
                          ) : (
                            <span>تکمیل ثبت‌نام و ورود</span>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
);
