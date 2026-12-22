import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile, SystemSettings, HabitKey, Cycle, DailyLog } from '../../../shared/types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../../shared/utils/dateUtils';
import { soundFX } from '../../utils/audioEffects';
import { ResponsiveSubTabBar, SubTabItem } from '../../shared/components/layout/ResponsiveSubTabBar';
import { 
  BUSHIDO_HABITS_PHILOSOPHY, 
  SUPPORT_CONTACT_CHANNELS, 
  BUSHIDO_SYSTEM_RULES, 
  BUSHIDO_DAILY_MISSION_GUIDE 
} from '../../data/moreTabData';
import { APP_BUILD_ID } from '../../shared/pwa/appBuildInfo';
import { 
  User, 
  Crown, 
  ShieldCheck, 
  Download, 
  RotateCcw, 
  Check, 
  LogIn, 
  LogOut, 
  Moon, 
  Database, 
  AlertTriangle, 
  CheckCircle2, 
  Menu, 
  Settings,
  Sliders,
  Sun, 
  Dumbbell, 
  BookOpen, 
  PenTool, 
  Briefcase, 
  Send, 
  Radio, 
  Mail, 
  Headphones, 
  Info, 
  ExternalLink, 
  BookMarked,
  Clock,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Award,
  AlertOctagon,
  Target,
  Archive,
  Sparkles,
  Compass,
  Smartphone,
  Share
} from 'lucide-react';
import { ProfileAccountSection } from './components/ProfileAccountSection';
import { ProfileSystemSection } from './components/ProfileSystemSection';
import { ProfileHabitsSection } from './components/ProfileHabitsSection';
import { ProfileSupportSection } from './components/ProfileSupportSection';
import { isFeatureEnabled } from '../../../shared/config/featureFlags';
import { resolveOfferStatus } from '../../../shared/offer/entitlement';
import { reminderRange } from '../../../shared/calendar/eveningReminder';

import { Card, List, ListRow, PageHeader, RowButton } from '../../design-system';

/** One gateway row (settings page type, ADR-039): icon chip, label, chevron; same row as every list. */
function MoreGatewayLink({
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
  onNavigateToGoals?: () => void;
  /** Cycle history (archives). */
  onNavigateToArchives?: () => void;
  featureFlags?: import('../../../shared/config/featureFlags').FeatureFlags | null;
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

type SettingsSection = 'account' | 'settings' | 'habits' | 'support';

const HABIT_ICONS_MAP: Record<HabitKey, React.ComponentType<{ className?: string }>> = {
  wakeUp: Sun,
  workout: Dumbbell,
  study: BookOpen,
  journal: PenTool
};

const RULE_ICONS_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  CheckCircle2,
  Award,
  AlertOctagon
};

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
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
  onNavigateToGoals,
  onNavigateToArchives,
  featureFlags = null,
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
  const [activeSection, setActiveSection] = useState<SettingsSection>('account');
  const [navDirection, setNavDirection] = useState<number>(0);
  const [expandedHabitKey, setExpandedHabitKey] = useState<HabitKey | string | null>('wakeUp');

  const currentCutoff = userProfile.nightOwlCutoffHour ?? settings.nightOwlCutoffHour ?? DEFAULT_NIGHT_OWL_CUTOFF_HOUR;
  const offerPass = resolveOfferStatus(userProfile).pass;

  const SECTIONS_LIST: SettingsSection[] = ['account', 'settings', 'habits', 'support'];

  const switchSection = (newSec: SettingsSection) => {
    const currIdx = SECTIONS_LIST.indexOf(activeSection);
    const nextIdx = SECTIONS_LIST.indexOf(newSec);
    if (currIdx !== nextIdx) {
      setNavDirection(nextIdx > currIdx ? 1 : -1);
      setActiveSection(newSec);
    }
  };

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, select, [data-no-swipe], [contenteditable="true"]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;

    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    const elapsed = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    const isQuickFlick = elapsed < 280 && Math.abs(deltaX) >= 45;
    const isStandardSwipe = Math.abs(deltaX) >= 65;

    if ((isStandardSwipe || isQuickFlick) && Math.abs(deltaX) > Math.abs(deltaY) * 1.8) {
      const currIdx = SECTIONS_LIST.indexOf(activeSection);
      if (deltaX < 0) {
        if (currIdx < SECTIONS_LIST.length - 1) {
          switchSection(SECTIONS_LIST[currIdx + 1]);
        }
      } else {
        if (currIdx > 0) {
          switchSection(SECTIONS_LIST[currIdx - 1]);
        }
      }
    }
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

  const SECTIONS_CONFIG: SubTabItem<SettingsSection>[] = [
    { id: 'account', label: 'حساب', icon: User },
    { id: 'settings', label: 'تنظیمات', icon: Settings },
    { id: 'habits', label: 'راهنما', icon: BookMarked },
    { id: 'support', label: 'پشتیبانی', icon: Headphones },
  ];

  return (
    <div 
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="ds-page-stack animate-in fade-in duration-200 select-none touch-pan-y w-full"
      dir="rtl"
    >
      {/* Settings page type (ADR-039): a plain page header, no hero. The pass status lives once, in «حساب». */}
      <PageHeader id="more-page-header" title="بیشتر" subtitle="حساب، تنظیمات، راهنما و سوابق" />

      {onNavigateToArchives || onNavigateToBootcamp || userProfile.isAdmin === true ? (
        <nav aria-label="درگاه‌ها">
          <Card>
            <List>
              {onNavigateToArchives && (
                <MoreGatewayLink id="more-tab-archives-entry" label="سوابق فصل‌ها" icon={Archive} onClick={onNavigateToArchives} />
              )}
              {onNavigateToBootcamp && (
                <MoreGatewayLink id="more-tab-bootcamp-entry" label="راهنمای انضباط" icon={BookOpen} onClick={onNavigateToBootcamp} />
              )}
              {userProfile.isAdmin === true && (
                <MoreGatewayLink id="more-tab-admin-entry" label="مدیریت" icon={ShieldCheck} onClick={onNavigateToAdmin} />
              )}
            </List>
          </Card>
        </nav>
      ) : null}

      {/* Progressive Disclosure: Segmented Categorization Bar */}
      <ResponsiveSubTabBar<SettingsSection>
        tabs={SECTIONS_CONFIG}
        activeTab={activeSection}
        onSelectTab={switchSection}
        layoutId="activeSettingsSectionIndicator"
      />

      {/* Animated Swipeable Sections Container */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
          className="space-y-4"
        >
          {/* Section 1: Account & Cycle Pass */}
          {activeSection === 'account' && (
            <ProfileAccountSection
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

          {/* Section 2: System Settings & Database Vault (Unified Master Card) */}
          {activeSection === 'settings' && (
            <ProfileSystemSection
              currentCutoff={currentCutoff}
              cutoffHoursList={cutoffHoursList}
              handleSelectCutoffHour={handleSelectCutoffHour}
              analyticsOptOut={Boolean(userProfile.analyticsOptOut)}
              onToggleAnalyticsOptOut={handleToggleAnalyticsOptOut}
              reminderRange={logicalToday ? reminderRange(cycles, logicalToday) : null}
            />
          )}

          {/* Section 3: Habit Philosophies & Guidelines */}
          {activeSection === 'habits' && (
            <ProfileHabitsSection
              expandedHabitKey={expandedHabitKey}
              setExpandedHabitKey={setExpandedHabitKey}
              onReplayTour={onReplayTour}
            />
          )}

          {/* Section 4: Support & Contact Channels */}
          {activeSection === 'support' && (
            <ProfileSupportSection />
          )}
        </motion.div>
      </AnimatePresence>

      <p
        className="mt-6 mb-2 text-center text-xs font-mono text-role-muted select-none pointer-events-none cursor-default"
        dir="ltr"
        data-testid="bushido-build-stamp"
        title="شناسهٔ ساخت فعلی کلاینت"
      >
        build {APP_BUILD_ID}
      </p>
    </div>
  );
};
