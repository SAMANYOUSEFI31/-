import React from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../utils/numberUtils';
import {
  Flame, Crown, ShieldCheck, User
} from 'lucide-react';

export interface NavbarStatusControlsProps {
  [key: string]: any;
}

export const NavbarStatusControls: React.FC<NavbarStatusControlsProps> = ({
  activeTab,
  metrics,
  onOpenAuthModal,
  onOpenPaymentModal,
  onSelectTab,
  setShowStreakInfo,
  userProfile
}) => (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* S2b D9: open-debt hub counter removed; optional autopsy lives on Battlefield. */}

              {/* Pure Streak Flame */}
              <button 
                type="button"
                onClick={() => setShowStreakInfo(true)}
                className="h-8 sm:h-9 bg-orange-subtle border border-orange-subtle hover:bg-orange-subtle/80 text-orange px-2.5 sm:px-3 radius-capsule inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold shrink-0 cursor-pointer shadow-xs transition active:scale-95 touch-manipulation focus-ring-tactical"
                title="زنجیرهٔ این چرخه: روزهای استاندارد پیاپی — برای جزئیات بزن"
                aria-label={`زنجیرهٔ این چرخه: ${toPersianDigits(metrics.pureStreak)} روز`}
              >
                <Flame className="w-3.5 h-3.5 shrink-0 fill-current text-orange animate-flame-flicker" />
                <span className="whitespace-nowrap font-mono">{toPersianDigits(metrics.pureStreak)} <span className="hidden xs:inline">روز</span></span>
              </button>

              {/* VIP Upgrade CTA (Only shown to non-VIPs as per rules) */}
              {!userProfile.isVip && (
                <button
                  type="button"
                  onClick={onOpenPaymentModal}
                  className="btn-contract-mastery h-8 sm:h-9 min-w-[44px] px-2.5 sm:px-3 radius-component text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1 sm:gap-1.5 shadow-subtle shrink-0 touch-manipulation focus-ring-tactical"
                  title="ارتقا به حساب سامورایی ویژه"
                >
                  <Crown className="w-3.5 h-3.5 text-canvas-root shrink-0" />
                  <span className="font-black">VIP</span>
                </button>
              )}

              {/* User Profile / Auth Action */}
              <button
                type="button"
                onClick={onOpenAuthModal}
                className={`h-8 sm:h-9 min-w-11 radius-component px-2 sm:px-2.5 inline-flex items-center justify-center relative cursor-pointer transition shadow-subtle shrink-0 active:scale-95 touch-manipulation focus-ring-tactical ${
                  userProfile.isVip 
                    ? 'surface-z1 hover:bg-amber-subtle text-amber border-amber-subtle' 
                    : 'surface-z1 hover:surface-z2 text-role-secondary hover:text-role-primary border-subtle'
                }`}
                title={userProfile.isVip ? "حساب سامورایی ویژه - ورود به حساب کاربری یا ویرایش" : "ورود به حساب کاربری یا ویرایش اطلاعات"}
                aria-label="پروفایل و ورود به حساب کاربری"
              >
                <User className={`w-3.5 h-3.5 shrink-0 ${userProfile.isVip ? 'fill-current' : ''}`} />
              </button>

              {/* Admin Panel Quick Access Button */}
              {userProfile.isAdmin && (
                <button
                  type="button"
                  onClick={() => onSelectTab('admin')}
                  className={`h-8 sm:h-9 min-w-[44px] bg-alert-subtle border border-alert hover:bg-alert-subtle text-alert px-2 sm:px-2.5 radius-component text-[10px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition shrink-0 touch-manipulation focus-ring-tactical ${
                    activeTab === 'admin' ? 'bg-alert text-role-primary border-alert shadow-subtle' : ''
                  }`}
                  title="ورود به پنل مدیریت"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-alert shrink-0" />
                  <span className="hidden sm:inline">پنل مدیریت</span>
                  <span className="sm:hidden">مدیر</span>
                </button>
              )}
            </div>
);
