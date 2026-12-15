import React from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import type { AuthTab } from '../../../app/routing/authTabNavigation';

export interface AuthForgotPanelProps {
  forgotStep: 'request' | 'reset';
  setForgotStep: (step: 'request' | 'reset') => void;
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  otpCode: string;
  setOtpCode: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  showNewPassword: boolean;
  setShowNewPassword: (v: boolean) => void;
  errorField: string | null;
  errorMessage: string | null;
  setErrorField: (v: any) => void;
  setErrorMessage: (v: string | null) => void;
  isLoading: boolean;
  resendCooldown: number;
  debugOtp?: string | null;
  handleForgotRequestOtp: (e?: React.FormEvent) => void;
  handleResetPassword: (e: React.FormEvent) => void;
  switchTab: (tab: AuthTab) => void;
}

export const AuthForgotPanel: React.FC<AuthForgotPanelProps> = ({
  forgotStep,
  setForgotStep,
  phoneNumber,
  setPhoneNumber,
  otpCode,
  setOtpCode,
  newPassword,
  setNewPassword,
  showNewPassword,
  setShowNewPassword,
  errorField,
  errorMessage,
  setErrorField,
  setErrorMessage,
  isLoading,
  resendCooldown,
  debugOtp,
  handleForgotRequestOtp,
  handleResetPassword,
  switchTab,
}) => (
                <div role="tabpanel" id="auth-panel-forgot" aria-labelledby="auth-tab-forgot">
                  {forgotStep === 'request' ? (
                    <form onSubmit={handleForgotRequestOtp} className="space-y-4">
                      <p className="text-xs text-role-secondary leading-relaxed">
                        جهت بازیابی رمز عبور، شماره موبایل ثبت‌نام‌شده در سامانه را وارد کنید تا کد تایید امن برای شما پیامک شود.
                      </p>

                      <div>
                        <label htmlFor="auth-forgot-phone" className="block text-xs font-bold text-role-secondary mb-1.5">
                          شماره موبایل
                        </label>
                        <input
                          id="auth-forgot-phone"
                          type="tel"
                          autoComplete="tel"
                          value={phoneNumber}
                          onChange={e => setPhoneNumber(e.target.value)}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          aria-invalid={errorField === 'phone'}
                          aria-describedby={errorMessage ? "auth-forgot-error" : undefined}
                          className="w-full surface-z2 border-standard radius-container px-4 py-3 text-sm text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition tracking-wider text-left font-mono"
                          dir="ltr"
                          autoFocus
                        />
                      </div>

                      {errorMessage && (
                        <div id="auth-forgot-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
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
                            <span>ارسال کد تایید بازیابی</span>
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
                          className="text-xs text-role-secondary hover:text-role-primary transition-colors cursor-pointer"
                        >
                          بازگشت به <span className="font-bold text-reward underline">صفحه ورود</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleResetPassword} className="space-y-4">
                      <div role="status" aria-live="polite" className="bg-reward-subtle border border-reward-subtle radius-container p-3.5 text-xs text-reward">
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-reward shrink-0" />
                            <span className="font-bold">کد بازیابی ارسال شد به:</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotStep('request');
                              setErrorField(null);
                              setErrorMessage('');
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
                            <span className="text-reward">کد تایید آزمایشی:</span>
                            <span className="font-mono font-bold text-reward surface-z2 px-2 py-0.5 radius-control-sm">
                              {toPersianDigits(debugOtp)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label htmlFor="auth-forgot-otp" className="block text-xs font-bold text-role-secondary">
                            کد تایید ۵ رقمی
                          </label>
                          {resendCooldown > 0 ? (
                            <span role="status" aria-live="polite" className="text-xs text-role-muted font-mono">
                              ارسال مجدد تا {toPersianDigits(resendCooldown)} ثانیه
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleForgotRequestOtp()}
                              disabled={isLoading}
                              className="text-xs text-reward hover:underline cursor-pointer whitespace-nowrap"
                            >
                              ارسال مجدد کد
                            </button>
                          )}
                        </div>
                        <input
                          id="auth-forgot-otp"
                          type="text"
                          maxLength={6}
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value)}
                          placeholder="_____ "
                          aria-invalid={errorField === 'otp'}
                          aria-describedby={errorMessage ? "auth-forgot-reset-error" : undefined}
                          className="w-full surface-z2 border-standard radius-container px-4 py-3 text-center text-lg tracking-[0.4em] font-mono text-reward placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                          dir="ltr"
                          autoFocus
                        />
                      </div>

                      <div>
                        <label htmlFor="auth-forgot-new-password" className="block text-xs font-bold text-role-secondary mb-1.5">
                          رمز عبور جدید (حداقل ۸ نویسه)
                        </label>
                        <div className="relative">
                          <input
                            id="auth-forgot-new-password"
                            type={showNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            placeholder="رمز عبور جدید را وارد کنید"
                            aria-invalid={errorField === 'newPassword'}
                            aria-describedby={errorMessage ? "auth-forgot-reset-error" : undefined}
                            className="w-full surface-z2 border-standard radius-container pl-11 pr-4 py-3 text-sm text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                            dir="ltr"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword(!showNewPassword)}
                            aria-label={showNewPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            title={showNewPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            aria-pressed={showNewPassword}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-role-muted hover:text-role-primary transition p-1"
                          >
                            {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {errorMessage && (
                        <div id="auth-forgot-reset-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setForgotStep('request')}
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
                            <span>تغییر رمز و ورود</span>
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
);
