import React from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import type { AuthTab } from '../../../app/routing/authTabNavigation';

import { Button, TextField } from '../../../design-system';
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
                      <label htmlFor="auth-login-phone" className="block text-xs font-bold text-role-secondary mb-2">
                        شماره موبایل
                      </label>
                      <div className="relative">
                        <TextField
                          id="auth-login-phone"
                          type="tel"
                          autoComplete="tel"
                          value={phoneNumber}
                          onChange={e => setPhoneNumber(e.target.value)}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          aria-invalid={errorField === 'phone'}
                          aria-describedby={errorMessage ? "auth-login-error" : undefined}
                          className="tracking-wider text-left font-mono"
                          dir="ltr"
                          autoFocus
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label htmlFor="auth-login-password" className="block text-xs font-bold text-role-secondary">
                          رمز عبور
                        </label>
                        <Button variant="link"
                          type="button"
                          onClick={() => {
                            switchTab('forgot');
                            setForgotStep('request');
                          }}
                          className="text-xs whitespace-nowrap focus-ring-tactical"
                        >
                          فراموشی رمز عبور؟
                        </Button>
                      </div>
                      <div className="relative" dir="ltr">
                        <TextField
                          id="auth-login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          placeholder="رمز عبور خود را وارد نمایید"
                          aria-invalid={errorField === 'password'}
                          aria-describedby={errorMessage ? "auth-login-error" : undefined}
                          className="ps-11"
                          dir="ltr"
                        />
                        <Button variant="icon"
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                          title={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                          aria-pressed={showPassword}
                          className="absolute start-1 top-1/2 -translate-y-1/2 w-9 h-9 hit-area-44 focus-ring-tactical"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </Button>
                      </div>
                    </div>

                    {errorMessage && (
                      <div id="auth-login-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <Button variant="mastery"
                      type="submit"
                      disabled={isLoading}
                      className="w-full min-h-11 font-bold text-sm py-4 radius-container shadow-raised flex items-center justify-center gap-2 whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                    >
                      {isLoading ? (
                        <span className="w-5 h-5 border-2 border-current border-t-transparent radius-pill animate-spin motion-reduce:animate-none"></span>
                      ) : (
                        <>
                          <span>ورود به سامانه</span>
                          <ArrowRight className="w-4 h-4 rotate-180" />
                        </>
                      )}
                    </Button>

                    <div className="text-center pt-2">
                      <Button variant="link"
                        type="button"
                        onClick={() => {
                          switchTab('register');
                          setRegisterStep('request');
                        }}
                        className="is-quiet text-xs focus-ring-tactical"
                      >
                        حساب کاربری ندارید؟ <span className="font-bold text-role-primary underline">ثبت‌نام پیامکی کنید</span>
                      </Button>
                    </div>
                  </form>
                </div>
);
