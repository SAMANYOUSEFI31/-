import React from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import type { AuthTab } from '../../../app/routing/authTabNavigation';

import { Button, TextField } from '../../../design-system';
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
                        <label htmlFor="auth-forgot-phone" className="block text-xs font-bold text-role-secondary mb-2">
                          شماره موبایل
                        </label>
                        <TextField
                          id="auth-forgot-phone"
                          type="tel"
                          autoComplete="tel"
                          value={phoneNumber}
                          onChange={e => setPhoneNumber(e.target.value)}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          aria-invalid={errorField === 'phone'}
                          aria-describedby={errorMessage ? "auth-forgot-error" : undefined}
                          className="tracking-wider text-left font-mono"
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

                      <Button variant="mastery"
                        type="submit"
                        disabled={isLoading}
                        className="w-full min-h-11 font-bold text-sm py-4 radius-container shadow-raised flex items-center justify-center gap-2 whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                      >
                        {isLoading ? (
                          <span className="w-5 h-5 border-2 border-current border-t-transparent radius-pill animate-spin motion-reduce:animate-none"></span>
                        ) : (
                          <>
                            <span>ارسال کد تایید بازیابی</span>
                            <ArrowRight className="w-4 h-4 rotate-180" />
                          </>
                        )}
                      </Button>

                      <div className="text-center pt-2">
                        <Button variant="link"
                          type="button"
                          onClick={() => {
                            switchTab('login');
                          }}
                          className="is-quiet text-xs focus-ring-tactical"
                        >
                          بازگشت به <span className="font-bold text-role-primary underline">صفحه ورود</span>
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleResetPassword} className="space-y-4">
                      <div role="status" aria-live="polite" className="bg-success-subtle border border-success-subtle radius-container p-3 text-xs text-role-primary">
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                            <span className="font-bold text-success">کد بازیابی ارسال شد به:</span>
                          </div>
                          <Button variant="link"
                            type="button"
                            onClick={() => {
                              setForgotStep('request');
                              setErrorField(null);
                              setErrorMessage('');
                            }}
                            className="text-xs whitespace-nowrap focus-ring-tactical"
                          >
                            تغییر شماره
                          </Button>
                        </div>
                        <span className="font-mono text-role-secondary block text-left" dir="ltr">
                          {toPersianDigits(phoneNumber)}
                        </span>
                        {debugOtp && (
                          <div className="mt-2 pt-2 border-t border-success-subtle flex items-center justify-between text-xs">
                            <span className="text-role-secondary">کد تایید آزمایشی:</span>
                            <span className="font-mono font-bold text-role-primary surface-z2 px-2 py-0.5 radius-control-sm">
                              {toPersianDigits(debugOtp)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label htmlFor="auth-forgot-otp" className="block text-xs font-bold text-role-secondary">
                            کد تایید ۵ رقمی
                          </label>
                          {resendCooldown > 0 ? (
                            <span role="status" aria-live="polite" className="text-xs text-role-muted font-mono">
                              ارسال مجدد تا {toPersianDigits(resendCooldown)} ثانیه
                            </span>
                          ) : (
                            <Button variant="link"
                              type="button"
                              onClick={() => handleForgotRequestOtp()}
                              disabled={isLoading}
                              className="text-xs whitespace-nowrap focus-ring-tactical"
                            >
                              ارسال مجدد کد
                            </Button>
                          )}
                        </div>
                        <TextField
                          id="auth-forgot-otp"
                          type="text"
                          maxLength={6}
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value)}
                          placeholder="_____ "
                          aria-invalid={errorField === 'otp'}
                          aria-describedby={errorMessage ? "auth-forgot-reset-error" : undefined}
                          className="text-center text-lg tracking-[0.4em] font-mono"
                          dir="ltr"
                          autoFocus
                        />
                      </div>

                      <div>
                        <label htmlFor="auth-forgot-new-password" className="block text-xs font-bold text-role-secondary mb-2">
                          رمز عبور جدید (حداقل ۸ نویسه)
                        </label>
                        <div className="relative" dir="ltr">
                          <TextField
                            id="auth-forgot-new-password"
                            type={showNewPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            placeholder="رمز عبور جدید را وارد کنید"
                            aria-invalid={errorField === 'newPassword'}
                            aria-describedby={errorMessage ? "auth-forgot-reset-error" : undefined}
                            className="ps-11"
                            dir="ltr"
                          />
                          <Button variant="icon"
                            type="button"
                            onClick={() => setShowNewPassword(!showNewPassword)}
                            aria-label={showNewPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            title={showNewPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            aria-pressed={showNewPassword}
                            className="absolute start-1 top-1/2 -translate-y-1/2 w-9 h-9 hit-area-44 focus-ring-tactical"
                          >
                            {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </Button>
                        </div>
                      </div>

                      {errorMessage && (
                        <div id="auth-forgot-reset-error" role="alert" aria-live="assertive" className="bg-danger-subtle border border-danger-subtle radius-control p-3 text-xs text-role-primary flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <Button variant="secondary"
                          type="button"
                          onClick={() => setForgotStep('request')}
                          className="w-1/3 min-h-11 text-xs font-bold py-4 radius-container whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                        >
                          تغییر شماره
                        </Button>
                        <Button variant="mastery"
                          type="submit"
                          disabled={isLoading}
                          className="w-2/3 min-h-11 font-bold text-sm py-4 radius-container shadow-raised flex items-center justify-center gap-2 whitespace-nowrap motion-reduce:transform-none focus-ring-tactical touch-manipulation"
                        >
                          {isLoading ? (
                            <span className="w-5 h-5 border-2 border-current border-t-transparent radius-pill animate-spin motion-reduce:animate-none"></span>
                          ) : (
                            <span>تغییر رمز و ورود</span>
                          )}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
);
