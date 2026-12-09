import React from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../utils/numberUtils';
import { haptics } from '../../../../utils/haptics';
import { soundFX } from '../../../../utils/audioEffects';
import {
  Swords, LayoutDashboard, Archive, Menu, Flame, AlertTriangle, ChevronDown,
  Crown, ShieldCheck, Plus, Trash2, User, X
} from 'lucide-react';

export interface NavbarStatusControlsProps {
  [key: string]: any;
}

export const NavbarStatusControls: React.FC<NavbarStatusControlsProps> = ({
  activeTab,
  displayedDebtCount,
  metrics,
  onOpenAuthModal,
  onOpenDebtAutopsy,
  onOpenPaymentModal,
  onSelectTab,
  setShowStreakInfo,
  userProfile
}) => (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Debt Alert Badge */}
              {displayedDebtCount > 0 && (
                <button 
                  type="button"
                  onClick={() => {
                    if (onOpenDebtAutopsy) {
                      onOpenDebtAutopsy();
                    } else {
                      onSelectTab('battlefield');
                    }
                  }}
                  className="h-8 sm:h-9 min-w-[44px] bg-debt-subtle border border-debt hover:bg-debt-subtle text-debt px-2 sm:px-2.5 radius-component text-[10px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer animate-pulse motion-reduce:animate-none shrink-0 shadow-subtle transition touch-manipulation focus-ring-tactical"
                  title="کلیک برای کالبدشکافی و تسویه فوری بدهی"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-debt shrink-0" />
                  <span className="hidden xs:inline">{toPersianDigits(displayedDebtCount)} بدهی باز</span>
                  <span className="xs:hidden">{toPersianDigits(displayedDebtCount)}!</span>
                </button>
              )}

              {/* Pure Streak Flame */}
              <button 
                type="button"
                onClick={() => setShowStreakInfo(true)}
                className="h-8 sm:h-9 bg-orange-subtle border border-orange-subtle hover:bg-orange-subtle/80 text-orange px-2.5 sm:px-3 radius-capsule inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold shrink-0 cursor-pointer shadow-xs transition active:scale-95 touch-manipulation focus-ring-tactical"
                title="تعداد روزهای زنجیره خالص متوالی بدون شکست - کلیک برای جزئیات"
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
                className={`h-8 sm:h-9 min-w-[32px] sm:min-w-[36px] radius-component px-2 sm:px-2.5 inline-flex items-center justify-center relative cursor-pointer transition shadow-subtle shrink-0 active:scale-95 touch-manipulation focus-ring-tactical ${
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
                  className={`h-8 sm:h-9 min-w-[44px] bg-debt-subtle border border-debt hover:bg-debt-subtle text-debt px-2 sm:px-2.5 radius-component text-[10px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition shrink-0 touch-manipulation focus-ring-tactical ${
                    activeTab === 'admin' ? 'bg-debt text-role-primary border-debt shadow-subtle' : ''
                  }`}
                  title="ورود به پنل مدیریت"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-debt shrink-0" />
                  <span className="hidden sm:inline">پنل مدیریت</span>
                  <span className="sm:hidden">مدیر</span>
                </button>
              )}
            </div>
);
