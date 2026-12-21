import React from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import type { AuthTab } from '../../../app/routing/authTabNavigation';

import { Button, TextField } from '../../../design-system';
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
                        <label htmlFor="auth-register-phone" className="block text-xs font-bold text-role-secondary mb-2">
                          شماره موبایل (جهت دریافت کد تایید)
                        </label>
                        <TextField
                          id="auth-register-phone"
                          type="tel"
                          autoComplete="tel"
                          value={phoneNumber}
                          onChange={e => setPhoneNumber(e.target.value)}
                          placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                          aria-invalid={errorField === 'phone'}
                          aria-describedby={errorMessage ? "auth-register-error" : undefined}
                          className="text-start font-mono"
                          dir="ltr"
                          autoFocus
                        />
                        <p className="text-xs text-role-muted mt-1 leading-relaxed">
                          مالکیت شماره از طریق کد پیامکی ۵ رقمی راستی‌آزمایی خواهد شد.
                        </p>
                      </div>

                      <div>
                        <label htmlFor="auth-register-name" className="block text-xs font-bold text-role-secondary mb-2">
                          نام یا لقب سامورایی (اختیاری)
                        </label>
                        <TextField
                          id="auth-register-name"
                          type="text"
                          value={name}
                          onChange={e => setName(e.target.value)}
                          placeholder="مثال: سهراب یا نام شما"
                          
                        />
                      </div>

                      {errorMessage && (
                        <div id="auth-register-error" role="alert" aria-live="assertive" className="ds-form-error">
                          <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <Button variant="primary" loading={isLoading}
                        type="submit"
                        disabled={isLoading}
                        className="w-full"
                      >
                        <span>دریافت کد تایید پیامکی</span>
                        <ArrowRight className="w-4 h-4 rotate-180" />
                      </Button>

                      <div className="text-center pt-2">
                        <Button variant="link"
                          type="button"
                          onClick={() => {
                            switchTab('login');
                          }}
                          className="is-quiet"
                        >
                          قبلاً ثبت‌نام کرده‌اید؟ <span className="font-bold text-role-primary underline">وارد شوید</span>
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleRegisterVerifyOtp} className="space-y-4">
                      <div role="status" aria-live="polite" className="bg-success-subtle border border-success-subtle radius-container p-3 text-xs text-role-primary">
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                            <span className="font-bold text-success">ارسال کد تایید به شماره:</span>
                          </div>
                          <Button variant="link"
                            type="button"
                            onClick={() => {
                              setRegisterStep('request');
                              setErrorMessage('');
                              setErrorField(null);
                            }}
                          >
                            تغییر شماره
                          </Button>
                        </div>
                        <span className="font-mono text-role-secondary block text-left" dir="ltr">
                          {toPersianDigits(phoneNumber)}
                        </span>
                        {debugOtp && (
                          <div className="mt-2 pt-2 border-t border-success-subtle flex items-center justify-between text-xs">
                            <span className="text-role-secondary">کد تایید پیامکی (محیط آزمایشی):</span>
                            <span className="font-mono font-bold text-role-primary surface-z2 px-2 py-0.5 radius-control-sm">
                              {toPersianDigits(debugOtp)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label htmlFor="auth-register-otp" className="block text-xs font-bold text-role-secondary">
                            کد تایید ۵ رقمی
                          </label>
                          {resendCooldown > 0 ? (
                            <span role="status" aria-live="polite" className="text-xs text-role-muted font-mono">
                              ارسال مجدد تا {toPersianDigits(resendCooldown)} ثانیه
                            </span>
                          ) : (
                            <Button variant="link"
                              type="button"
                              onClick={() => handleRegisterRequestOtp()}
                              disabled={isLoading}
                            >
                              ارسال مجدد کد
                            </Button>
                          )}
                        </div>
                        <TextField
                          id="auth-register-otp"
                          type="text"
                          maxLength={6}
                          value={otpCode}
                          onChange={e => setOtpCode(e.target.value)}
                          placeholder="_____ "
                          aria-invalid={errorField === 'otp'}
                          aria-describedby={errorMessage ? "auth-register-verify-error" : undefined}
                          className="text-center font-mono"
                          dir="ltr"
                          autoFocus
                        />
                      </div>

                      <div>
                        <label htmlFor="auth-register-password" className="block text-xs font-bold text-role-secondary mb-2">
                          تعیین رمز عبور (حداقل ۸ نویسه)
                        </label>
                        <div className="relative" dir="ltr">
                          <TextField
                            id="auth-register-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder="رمز عبور دلخواه خود را تعیین کنید"
                            aria-invalid={errorField === 'password'}
                            aria-describedby={errorMessage ? "auth-register-verify-error" : undefined}
                            className="ps-11"
                            dir="ltr"
                          />
                          <Button variant="icon"
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            title={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                            aria-pressed={showPassword}
                            className="absolute start-0 top-1/2 -translate-y-1/2"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </Button>
                        </div>
                      </div>

                      {errorMessage && (
                        <div id="auth-register-verify-error" role="alert" aria-live="assertive" className="ds-form-error">
                          <AlertCircle className="w-4 h-4 shrink-0 text-danger" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <Button variant="secondary"
                          type="button"
                          onClick={() => {
                            setRegisterStep('request');
                            setErrorField(null);
                            setErrorMessage('');
                          }}
                          className="w-1/3"
                        >
                          تغییر شماره
                        </Button>
                        <Button variant="primary" loading={isLoading}
                          type="submit"
                          disabled={isLoading}
                          className="w-2/3"
                        >
                          <span>تکمیل ثبت‌نام و ورود</span>
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
);
