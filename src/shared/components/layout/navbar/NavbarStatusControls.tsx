import React from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../../../shared/utils/numberUtils';
import {
  Flame, Crown, ShieldCheck, User
} from 'lucide-react';

import { Button } from '../../../../design-system';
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
            <div className="flex items-center gap-2 shrink-0">
              {/* S2b D9: open-debt hub counter removed; optional autopsy lives on Battlefield. */}

              {/* Pure Streak Flame */}
              <button 
                type="button"
                onClick={() => setShowStreakInfo(true)}
                className="relative hit-y-44 h-8 sm:h-9 bg-streak-subtle border border-streak-subtle hover:bg-streak-subtle text-streak px-3 radius-pill inline-flex items-center justify-center gap-2 text-xs font-bold shrink-0 cursor-pointer shadow-raised transition active:scale-95 touch-manipulation focus-ring-tactical"
                title="زنجیرهٔ این چرخه: روزهای استاندارد پیاپی — برای جزئیات بزن"
                aria-label={`زنجیرهٔ این چرخه: ${toPersianDigits(metrics.pureStreak)} روز`}
              >
                <Flame className="w-3.5 h-3.5 shrink-0 fill-current text-streak animate-flame-flicker" />
                <span className="whitespace-nowrap font-mono">{toPersianDigits(metrics.pureStreak)} <span className="hidden xs:inline">روز</span></span>
              </button>

              {/* VIP Upgrade CTA (Only shown to non-VIPs as per rules) */}
              {!userProfile.isVip && (
                <Button variant="mastery"
                  type="button"
                  onClick={onOpenPaymentModal}
                  className="relative hit-y-44 h-8 sm:h-9 min-w-11 px-3 radius-control text-xs font-bold inline-flex items-center justify-center gap-1 sm:gap-2 shadow-raised shrink-0 touch-manipulation focus-ring-tactical"
                  title="ارتقا به حساب سامورایی ویژه"
                >
                  <Crown className="w-3.5 h-3.5 text-canvas-root shrink-0" />
                  <span className="font-bold">VIP</span>
                </Button>
              )}

              {/* User Profile / Auth Action */}
              <button
                type="button"
                onClick={onOpenAuthModal}
                className={`relative hit-y-44 h-8 sm:h-9 min-w-11 radius-control px-2 sm:px-3 inline-flex items-center justify-center relative cursor-pointer transition shadow-raised shrink-0 active:scale-95 touch-manipulation focus-ring-tactical ${
                  userProfile.isVip 
                    ? 'surface-z1 hover:bg-reward-subtle text-reward border-reward-subtle' 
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
                  className={`relative hit-y-44 h-8 sm:h-9 min-w-11 border-subtle px-2 sm:px-3 radius-control text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition shrink-0 touch-manipulation focus-ring-tactical ${
                    activeTab === 'admin' ? 'bg-selected text-role-primary' : 'surface-z1 hover:surface-z2 text-role-secondary hover:text-role-primary'
                  }`}
                  title="ورود به پنل مدیریت"
                >
                  {/* Admin is a role, not a danger: neutral like every other nav item (ADR-033). */}
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">پنل مدیریت</span>
                  <span className="sm:hidden">مدیر</span>
                </button>
              )}
            </div>
);

/** Rail placement (ADR-030 §3): the same streak control, stacked under the cycle switcher. */
export const NavbarRailStreak: React.FC<{ pureStreak: number; expanded: boolean; onOpen: () => void }> = ({
  pureStreak,
  expanded,
  onOpen,
}) => (
  <button
    type="button"
    onClick={onOpen}
    className={`h-9 w-full bg-streak-subtle border border-streak-subtle hover:bg-streak-subtle text-streak px-3 radius-pill inline-flex items-center gap-2 text-xs font-bold cursor-pointer touch-manipulation focus-ring-tactical transition-colors ${
      expanded ? 'justify-start' : 'justify-center'
    }`}
    aria-label={`زنجیرهٔ این چرخه: ${toPersianDigits(pureStreak)} روز`}
    title="زنجیرهٔ این چرخه"
  >
    <Flame className="w-3.5 h-3.5 shrink-0 fill-current text-streak" />
    <span className="whitespace-nowrap font-mono">
      {toPersianDigits(pureStreak)}
      {expanded ? <span className="font-sans"> روز زنجیره</span> : null}
    </span>
  </button>
);

/** Rail placement (ADR-030 §3): account, VIP and admin sit at the foot of the rail. */
export const NavbarRailAccount: React.FC<{
  expanded: boolean;
  activeTab: string;
  userProfile: { isVip: boolean; isAdmin?: boolean };
  onOpenAuthModal: () => void;
  onOpenPaymentModal: () => void;
  onSelectTab: (tab: string) => void;
}> = ({ expanded, activeTab, userProfile, onOpenAuthModal, onOpenPaymentModal, onSelectTab }) => {
  const row = `w-full min-h-11 px-3 radius-control inline-flex items-center gap-3 cursor-pointer touch-manipulation focus-ring-tactical transition-colors text-xs font-semibold ${
    expanded ? 'justify-start' : 'justify-center'
  }`;
  return (
    <div className="flex flex-col gap-1 w-full">
      {!userProfile.isVip && (
        <button type="button" onClick={onOpenPaymentModal} className={`${row} text-reward hover:bg-reward-subtle`} title="ارتقا به ویژه" aria-label="ارتقا به ویژه">
          <Crown className="w-5 h-5 shrink-0" />
          {expanded ? <span className="whitespace-nowrap">ارتقا</span> : null}
        </button>
      )}
      {userProfile.isAdmin && (
        <button
          type="button"
          onClick={() => onSelectTab('admin')}
          aria-current={activeTab === 'admin' ? 'page' : undefined}
          className={`${row} ${activeTab === 'admin' ? 'bg-selected text-role-primary' : 'text-role-secondary hover:text-role-primary hover:surface-z2'}`}
          title="پنل مدیریت"
          aria-label="پنل مدیریت"
        >
          <ShieldCheck className="w-5 h-5 shrink-0" />
          {expanded ? <span className="whitespace-nowrap">مدیریت</span> : null}
        </button>
      )}
      <button
        type="button"
        onClick={onOpenAuthModal}
        className={`${row} ${userProfile.isVip ? 'text-reward' : 'text-role-secondary'} hover:text-role-primary hover:surface-z2`}
        title="حساب"
        aria-label="حساب کاربری"
      >
        <User className={`w-5 h-5 shrink-0 ${userProfile.isVip ? 'fill-current' : ''}`} />
        {expanded ? <span className="whitespace-nowrap">حساب</span> : null}
      </button>
    </div>
  );
};
