import React, { useEffect, useRef, useState } from 'react';
import { UserProfile, SystemSettings, HabitKey, Cycle, DailyLog } from '../../../shared/types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../../shared/utils/dateUtils';
import { soundFX } from '../../utils/audioEffects';
import { APP_BUILD_ID } from '../../shared/pwa/appBuildInfo';
import { Archive, BookOpen, ChevronLeft, Compass, Headphones, Settings, ShieldCheck } from 'lucide-react';
import { ProfileAccountSection } from './components/ProfileAccountSection';
import { ProfileSystemSection } from './components/ProfileSystemSection';
import { ProfileHabitsSection } from './components/ProfileHabitsSection';
import { ProfileSupportSection } from './components/ProfileSupportSection';
import type { AccountSection } from './accountSections';
import { reminderRange } from '../../../shared/calendar/eveningReminder';

import { Card, List, ListRow, PageHeader, RowButton } from '../../design-system';

/** One row of the account list (settings page type, ADR-039): icon chip, label, chevron; same row as every list. */
function AccountLink({
  id,
  label,
  icon: Icon,
  onClick,
}: {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  onClick: () => void;
}) {
  return (
    <ListRow>
      <RowButton layout="item" id={id} onClick={onClick}>
        <span className="ds-row-item__chip">
          <Icon aria-hidden />
        </span>
        <span className="ds-row-item__title flex-1 text-start">{label}</span>
        <ChevronLeft className="w-4 h-4 text-role-muted shrink-0" aria-hidden="true" />
      </RowButton>
    </ListRow>
  );
}

interface ProfileSettingsViewProps {
  /** Which page of «حساب» is open; the router owns it (ADR-048). */
  section: AccountSection;
  onNavigateSection: (section: AccountSection) => void;
  userProfile: UserProfile;
  settings: SystemSettings;
  onUpdateCycle?: (updated: Cycle) => void;
  onUpdateUserProfile: (updated: UserProfile) => void;
  onUpdateSettings: (updated: SystemSettings) => void;
  onOpenPaymentModal: () => void;
  onOpenAuthModal: () => void;
  onQuickLogin?: (role: 'admin' | 'test_user') => void;
  onLogout: () => void;
  onResetData: () => void;
  onNavigateToAdmin: () => void;
  onNavigateToBootcamp?: () => void;
  /** Cycle history (archives). */
  onNavigateToArchives?: () => void;
  onReplayTour?: () => void;
  /** Unified app toast — replaces the local floating success banner */
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  cycles?: Cycle[];
  logs?: DailyLog[];
  reviews?: unknown[];
  goals?: unknown[];
  goalHabits?: unknown[];
  goalCheckins?: unknown[];
  goalHabitLinks?: unknown[];
  goalPillarLinks?: unknown[];
  /** Logical today (cutoff applied): the pause between seasons is judged on it. */
  logicalToday?: string;
  /** The server's user after a pass pause or resume. */
  onPassUpdated?: (user: UserProfile) => void;
  authToken?: string | null;
}

const PAGE_TITLES: Record<Exclude<AccountSection, 'profile'>, string> = {
  settings: 'تنظیمات',
  help: 'آشنایی با اپ',
  support: 'پشتیبانی',
};

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  section,
  onNavigateSection,
  userProfile,
  settings,
  onUpdateCycle,
  onUpdateUserProfile,
  onUpdateSettings,
  onOpenPaymentModal,
  onOpenAuthModal,
  onQuickLogin,
  onLogout,
  onResetData,
  onNavigateToAdmin,
  onNavigateToBootcamp,
  onNavigateToArchives,
  onReplayTour,
  onShowToast,
  cycles = [],
  logs = [],
  reviews = [],
  goals = [],
  goalHabits = [],
  goalCheckins = [],
  goalHabitLinks = [],
  goalPillarLinks = [],
  logicalToday,
  onPassUpdated,
  authToken = null,
}) => {
  const [expandedHabitKey, setExpandedHabitKey] = useState<HabitKey | string | null>('wakeUp');

  const currentCutoff = userProfile.nightOwlCutoffHour ?? settings.nightOwlCutoffHour ?? DEFAULT_NIGHT_OWL_CUTOFF_HOUR;

  // A page opened from the list goes back through history, so the phone's own Back and this button
  // agree; a page opened by its address has nothing behind it and goes to the list.
  const openedFromList = useRef(false);
  useEffect(() => {
    if (section === 'profile') openedFromList.current = false;
  }, [section]);
  const openPage = (page: AccountSection) => {
    openedFromList.current = true;
    onNavigateSection(page);
  };
  const backToList = () => {
    if (openedFromList.current) window.history.back();
    else onNavigateSection('profile');
  };

  const showNotice = (msg: string) => {
    if (onShowToast) {
      onShowToast(msg, 'success');
      return;
    }
  };

  const handleSelectCutoffHour = (hour: number) => {
    soundFX.playCheck();
    const updatedProfile = { ...userProfile, nightOwlCutoffHour: hour };
    const updatedSettings = { ...settings, nightOwlCutoffHour: hour };
    onUpdateUserProfile(updatedProfile);
    onUpdateSettings(updatedSettings);
    showNotice(`مهلت پایانی شبانه روی ساعت ${toPersianDigits(hour)}:۰۰ بامداد تنظیم شد.`);
  };

  const handleToggleAnalyticsOptOut = (nextOptOut: boolean) => {
    const updatedProfile = { ...userProfile, analyticsOptOut: nextOptOut };
    onUpdateUserProfile(updatedProfile);
    showNotice(
      nextOptOut
        ? 'ارسال رویدادهای محصولی خاموش شد.'
        : 'ارسال رویدادهای محصولی دوباره روشن شد.'
    );
  };

  const isLoggedIn = !!userProfile.id && userProfile.id !== 'guest' && !!(userProfile.phoneNumber || userProfile.email);

  // ADR-038: the day may end between midnight and 04:00; 03:00 is the default.
  const cutoffHoursList = [
    { hour: 0, label: 'نیمه‌شب (۰۰:۰۰)' },
    { hour: 1, label: `تا ${toPersianDigits(1)}:۰۰ بامداد` },
    { hour: 2, label: `تا ${toPersianDigits(2)}:۰۰ بامداد` },
    { hour: 3, label: `تا ${toPersianDigits(3)}:۰۰ بامداد (پیش‌فرض)` },
    { hour: 4, label: `تا ${toPersianDigits(4)}:۰۰ بامداد` }
  ];

  // Settings page type (ADR-039): plain header, rows in one card, no hero. One list, no second bar
  // of tabs under it (ADR-048).
  const links = (
    <nav aria-label="بخش‌های حساب">
      <Card>
        <List>
          <AccountLink id="account-settings-entry" label="تنظیمات" icon={Settings} onClick={() => openPage('settings')} />
          {onNavigateToArchives && (
            <AccountLink id="account-archives-entry" label="سوابق فصل‌ها" icon={Archive} onClick={onNavigateToArchives} />
          )}
          {onNavigateToBootcamp && (
            <AccountLink id="account-bootcamp-entry" label="راهنمای انضباط" icon={BookOpen} onClick={onNavigateToBootcamp} />
          )}
          <AccountLink id="account-help-entry" label="آشنایی با اپ" icon={Compass} onClick={() => openPage('help')} />
          <AccountLink id="account-support-entry" label="پشتیبانی" icon={Headphones} onClick={() => openPage('support')} />
          {userProfile.isAdmin === true && (
            <AccountLink id="account-admin-entry" label="مدیریت" icon={ShieldCheck} onClick={onNavigateToAdmin} />
          )}
        </List>
      </Card>
    </nav>
  );

  return (
    <div key={section} className="ds-page-stack animate-in fade-in duration-200 select-none w-full" dir="rtl">
      {section === 'profile' ? (
        <PageHeader id="account-page-header" title="حساب" />
      ) : (
        <PageHeader
          id="account-page-header"
          title={PAGE_TITLES[section]}
          back={{ label: 'بازگشت به حساب', onBack: backToList, id: 'account-page-back' }}
        />
      )}

      {section === 'profile' && (
        <ProfileAccountSection
          links={links}
          userProfile={userProfile}
          isLoggedIn={isLoggedIn}
          onOpenPaymentModal={onOpenPaymentModal}
          onOpenAuthModal={onOpenAuthModal}
          onLogout={onLogout}
          authToken={authToken}
          onShowToast={onShowToast}
          onResetData={onResetData}
          cycles={cycles}
          logicalToday={logicalToday}
          onPassUpdated={onPassUpdated}
          backup={{ cycles, logs, reviews, goals, goalHabits, goalCheckins, goalHabitLinks, goalPillarLinks }}
        />
      )}

      {section === 'settings' && (
        <ProfileSystemSection
          currentCutoff={currentCutoff}
          cutoffHoursList={cutoffHoursList}
          handleSelectCutoffHour={handleSelectCutoffHour}
          analyticsOptOut={Boolean(userProfile.analyticsOptOut)}
          onToggleAnalyticsOptOut={handleToggleAnalyticsOptOut}
          reminderRange={logicalToday ? reminderRange(cycles, logicalToday) : null}
        />
      )}

      {section === 'help' && (
        <ProfileHabitsSection
          expandedHabitKey={expandedHabitKey}
          setExpandedHabitKey={setExpandedHabitKey}
          onReplayTour={onReplayTour}
        />
      )}

      {section === 'support' && <ProfileSupportSection />}

      {section === 'profile' && (
        <p
          className="mt-6 mb-2 text-center text-xs font-mono text-role-muted select-none pointer-events-none cursor-default"
          dir="ltr"
          data-testid="bushido-build-stamp"
          title="شناسهٔ ساخت فعلی کلاینت"
        >
          build {APP_BUILD_ID}
        </p>
      )}
    </div>
  );
};
