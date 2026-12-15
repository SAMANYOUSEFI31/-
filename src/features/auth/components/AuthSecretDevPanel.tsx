import React from 'react';
import { Lock, ShieldCheck, User } from 'lucide-react';

import { Button } from '../../../design-system';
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
                <div className="pt-4 border-t border-reward-subtle space-y-3 animate-in fade-in motion-reduce:animate-none duration-[var(--duration-normal)]">
                  <div className="text-xs text-info font-bold flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-info" />
                      دسترسی مدیریت و توسعه:
                    </span>
                    <Button variant="secondary"
                      type="button"
                      onClick={() => {
                        setShowSecretDev(false);
                      }}
                      className="text-xs px-2 py-0.5 radius-control-sm whitespace-nowrap"
                    >
                      مخفی‌سازی
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="primary"
                      type="button"
                      onClick={() => handleQuickLogin('admin')}
                      disabled={isLoading}
                      className="radius-control p-3 text-start text-xs focus-ring-tactical"
                    >
                      <div className="flex items-center gap-2 font-bold text-role-primary">
                        <ShieldCheck className="w-3.5 h-3.5 text-role-primary" />
                        <span>ورود به عنوان مدیر</span>
                      </div>
                      <span className="text-xs text-role-secondary block mt-0.5">فرمانده ارشد (09375454050)</span>
                    </Button>

                    <Button variant="secondary"
                      type="button"
                      onClick={() => handleQuickLogin('test_user')}
                      disabled={isLoading}
                      className="radius-control p-3 text-start text-xs focus-ring-tactical"
                    >
                      <div className="flex items-center gap-2 font-bold text-role-primary">
                        <User className="w-3.5 h-3.5 text-info" />
                        <span>ورود کاربر تستی</span>
                      </div>
                      <span className="text-xs text-role-muted block mt-0.5">مشاهده از دید کاربر</span>
                    </Button>
                  </div>
                </div>
);
