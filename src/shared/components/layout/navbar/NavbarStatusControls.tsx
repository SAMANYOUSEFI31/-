import React from 'react';
import { toPersianDigits } from '../../../../../shared/utils/numberUtils';
import {
  Flame, Ticket, ShieldCheck, User
} from 'lucide-react';


/** A running streak keeps its status colour on icon and number; zero is quiet like any other control. */
const streakTone = (days: number) => (days > 0 ? 'streak' : undefined);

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
            <div className="layout-hub-group flex items-center flex-wrap ms-auto">
              {/* S2b D9: open-debt hub counter removed; optional autopsy lives on Battlefield. */}

              {/* Pure Streak Flame */}
              <button
                type="button"
                onClick={() => setShowStreakInfo(true)}
                data-tone={streakTone(metrics.pureStreak)}
                className="ds-hub-control hit-y-44 focus-ring-tactical"
                title="زنجیرهٔ این فصل: روزهای استاندارد پیاپی — برای جزئیات بزن"
                aria-label={`زنجیرهٔ این فصل: ${toPersianDigits(metrics.pureStreak)} روز`}
              >
                <Flame className={metrics.pureStreak ? 'fill-current animate-flame-flicker' : undefined} />
                <span className="whitespace-nowrap">{toPersianDigits(metrics.pureStreak)}<span className="layout-hub-detail"> روز</span></span>
              </button>

              {/* Cycle Pass entry (only without a usable pass; ADR-040) */}
              {!userProfile.hasPass && (
                <button
                  type="button"
                  onClick={onOpenPaymentModal}
                  className="ds-hub-control hit-y-44 focus-ring-tactical"
                  title="گذرنامهٔ فصل"
                  aria-label="گذرنامهٔ فصل"
                >
                  <Ticket aria-hidden="true" />
                  <span className="layout-hub-detail">گذرنامه</span>
                </button>
              )}

              {/* User Profile / Auth Action */}
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="ds-hub-control hit-y-44 focus-ring-tactical"
                title="ورود به حساب کاربری یا ویرایش اطلاعات"
                aria-label="پروفایل و ورود به حساب کاربری"
              >
                <User />
              </button>

              {/* Admin Panel Quick Access Button */}
              {userProfile.isAdmin && (
                <button
                  type="button"
                  onClick={() => onSelectTab('admin')}
                  aria-current={activeTab === 'admin' ? 'page' : undefined}
                  className="ds-hub-control layout-admin-action hit-y-44 focus-ring-tactical"
                  title="ورود به پنل مدیریت"
                  aria-label="پنل مدیریت"
                >
                  {/* Admin is a role, not a danger: neutral like every other nav item (ADR-033). */}
                  <ShieldCheck />
                  <span className="layout-hub-detail">مدیر</span>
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
    data-placement="rail"
    data-expanded={expanded || undefined}
    data-tone={streakTone(pureStreak)}
    className="ds-hub-control focus-ring-tactical"
    aria-label={`زنجیرهٔ این فصل: ${toPersianDigits(pureStreak)} روز`}
    title="زنجیرهٔ این فصل"
  >
    <Flame className={pureStreak ? 'fill-current' : undefined} />
    <span>
      {toPersianDigits(pureStreak)}
      {expanded ? ' روز زنجیره' : null}
    </span>
  </button>
);

/** Rail placement (ADR-030 §3): account, pass and admin sit at the foot of the rail. */
export const NavbarRailAccount: React.FC<{
  expanded: boolean;
  activeTab: string;
  userProfile: { hasPass: boolean; isAdmin?: boolean };
  onOpenAuthModal: () => void;
  onOpenPaymentModal: () => void;
  onSelectTab: (tab: string) => void;
}> = ({ expanded, activeTab, userProfile, onOpenAuthModal, onOpenPaymentModal, onSelectTab }) => {
  const row = `w-full layout-nav-row px-3 radius-control inline-flex items-center gap-3 cursor-pointer active:scale-95 touch-manipulation focus-ring-tactical transition-colors text-sm font-semibold ${
    expanded ? 'justify-start' : 'justify-center'
  }`;
  return (
    <div className="flex flex-col gap-1 w-full">
      {!userProfile.hasPass && (
        <button type="button" onClick={onOpenPaymentModal} className={`${row} text-role-secondary hover:text-role-primary hover:surface-z2`} title="گذرنامهٔ فصل" aria-label="گذرنامهٔ فصل">
          <Ticket className="layout-nav-icon shrink-0" />
          {expanded ? <span className="whitespace-nowrap">گذرنامه</span> : null}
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
          <ShieldCheck className="layout-nav-icon shrink-0" />
          {expanded ? <span className="whitespace-nowrap">مدیریت</span> : null}
        </button>
      )}
      <button
        type="button"
        onClick={onOpenAuthModal}
        className={`${row} text-role-secondary hover:text-role-primary hover:surface-z2`}
        title="حساب"
        aria-label="حساب کاربری"
      >
        <User className="layout-nav-icon shrink-0" />
        {expanded ? <span className="whitespace-nowrap">حساب</span> : null}
      </button>
    </div>
  );
};
