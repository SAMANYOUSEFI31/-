import React from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import type { AuthTab } from '../../../app/routing/authTabNavigation';

export interface AuthLoginPanelProps {
  phoneNumber: string;
  setPhoneNumber: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean) => void;
  errorField: string | null;
  errorMessage: string | null;
  isLoading: boolean;
  handleLogin: (e: React.FormEvent) => void;
  switchTab: (tab: AuthTab) => void;
  setForgotStep: (step: 'request' | 'reset') => void;
  setRegisterStep: (step: 'request' | 'verify') => void;
}

export const AuthLoginPanel: React.FC<AuthLoginPanelProps> = ({
  phoneNumber,
  setPhoneNumber,
  password,
  setPassword,
  showPassword,
  setShowPassword,
  errorField,
  errorMessage,
  isLoading,
  handleLogin,
  switchTab,
  setForgotStep,
  setRegisterStep,
}) => (
                <div role="tabpanel" id="auth-panel-login" aria-labelledby="auth-tab-login">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label htmlFor="auth-login-phone" className="block text-xs font-bold text-role-secondary mb-1.5">
                        شماره موبایل
                      </label>
                      <div className="relative">
                        <input
                          id="auth-login-phone"
                          type="tel"
                          autoComplete="tel"
                          value={phoneNumber}
                          onChange={e => setPhoneNumber(e.target.value)}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          aria-invalid={errorField === 'phone'}
                          aria-describedby={errorMessage ? "auth-login-error" : undefined}
                          className="w-full surface-z2 border-standard radius-container px-4 py-3 text-sm text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition tracking-wider text-left font-mono"
                          dir="ltr"
                          autoFocus
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="auth-login-password" className="block text-xs font-bold text-role-secondary">
                          رمز عبور
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            switchTab('forgot');
                            setForgotStep('request');
                          }}
                          className="text-xs text-role-primary underline cursor-pointer whitespace-nowrap"
                        >
                          فراموشی رمز عبور؟
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="auth-login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="رمز عبور خود را وارد نمایید"
                          aria-invalid={errorField === 'password'}
                          aria-describedby={errorMessage ? "auth-login-error" : undefined}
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
                      <div id="auth-login-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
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
                          <span>ورود به سامانه</span>
                          <ArrowRight className="w-4 h-4 rotate-180" />
                        </>
                      )}
                    </button>

                    <div className="text-center pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          switchTab('register');
                          setRegisterStep('request');
                        }}
                        className="text-xs text-role-secondary hover:text-role-primary transition-colors cursor-pointer"
                      >
                        حساب کاربری ندارید؟ <span className="font-bold text-role-primary underline">ثبت‌نام پیامکی کنید</span>
                      </button>
                    </div>
                  </form>
                </div>
);
