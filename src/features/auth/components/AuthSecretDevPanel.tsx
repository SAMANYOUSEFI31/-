import React from 'react';
import { Lock, ShieldCheck, User } from 'lucide-react';

export interface AuthSecretDevPanelProps {
  isLoading: boolean;
  handleQuickLogin: (role: 'admin' | 'test_user') => void;
  setShowSecretDev: (v: boolean) => void;
}

export const AuthSecretDevPanel: React.FC<AuthSecretDevPanelProps> = ({
  isLoading,
  handleQuickLogin,
  setShowSecretDev,
}) => (
                <div className="pt-4 border-t border-amber-subtle space-y-3 animate-in fade-in motion-reduce:animate-none duration-[var(--duration-normal)]">
                  <div className="text-micro text-amber font-bold flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber" />
                      دسترسی مدیریت و توسعه:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSecretDev(false);
                        try {
                          localStorage.setItem('bushido_secret_dev_mode', 'false');
                        } catch {}
                      }}
                      className="btn-contract-secondary text-micro px-2 py-0.5 radius-badge whitespace-nowrap"
                    >
                      مخفی‌سازی
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickLogin('admin')}
                      disabled={isLoading}
                      className="btn-contract-primary radius-component p-2.5 text-right text-xs focus-ring-tactical"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-white">
                        <ShieldCheck className="w-3.5 h-3.5 text-white" />
                        <span>ورود به عنوان مدیر</span>
                      </div>
                      <span className="text-micro text-zinc-300 block mt-0.5">فرمانده ارشد (09375454050)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickLogin('test_user')}
                      disabled={isLoading}
                      className="btn-contract-secondary radius-component p-2.5 text-right text-xs focus-ring-tactical"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-role-primary">
                        <User className="w-3.5 h-3.5 text-amber" />
                        <span>ورود کاربر تستی</span>
                      </div>
                      <span className="text-micro text-role-muted block mt-0.5">مشاهده از دید کاربر</span>
                    </button>
                  </div>
                </div>
);
