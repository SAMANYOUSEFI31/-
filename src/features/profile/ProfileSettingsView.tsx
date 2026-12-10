import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile, SystemSettings, HabitKey, Cycle } from '../../types';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { formatPersianDate, daysBetween } from '../../shared/utils/dateUtils';
import { BUSHIDO_CRIMSON_THEME } from '../../shared/utils/themeUtils';
import { soundFX } from '../../utils/audioEffects';
import { ResponsiveSubTabBar, SubTabItem } from '../../shared/components/layout/ResponsiveSubTabBar';
import { CustomHabitFields } from '../habits/CustomHabitFields';
import { 
  BUSHIDO_HABITS_PHILOSOPHY, 
  SUPPORT_CONTACT_CHANNELS, 
  BUSHIDO_SYSTEM_RULES, 
  BUSHIDO_SPECIAL_MISSION_GUIDE 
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
  Award,
  AlertOctagon,
  Target,
  Sparkles,
  Compass,
  Smartphone,
  Share
} from 'lucide-react';
import { ProfileAccountSection } from './components/ProfileAccountSection';
import { ProfileSystemSection } from './components/ProfileSystemSection';
import { ProfileHabitsSection } from './components/ProfileHabitsSection';
import { ProfileSupportSection } from './components/ProfileSupportSection';
import { isFeatureEnabled } from '../../config/featureFlags';

interface ProfileSettingsViewProps {
  userProfile: UserProfile;
  settings: SystemSettings;
  currentCycle?: Cycle | null;
  onUpdateCycle?: (updated: Cycle) => void;
  onUpdateUserProfile: (updated: UserProfile) => void;
  onUpdateSettings: (updated: SystemSettings) => void;
  onOpenPaymentModal: () => void;
  onOpenAuthModal: () => void;
  onQuickLogin?: (role: 'admin' | 'test_user') => void;
  onLogout: () => void;
  onResetData: () => void;
  onExportData: () => void;
  onNavigateToAdmin: () => void;
  onNavigateToBootcamp?: () => void;
  onNavigateToGoals?: () => void;
  featureFlags?: import('../../config/featureFlags').FeatureFlags | null;
  onReplayTour?: () => void;
  /** Unified app toast — replaces the local floating success banner */
  onShowToast?: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

type SettingsSection = 'account' | 'settings' | 'habits' | 'support';

const HABIT_ICONS_MAP: Record<HabitKey, React.ComponentType<{ className?: string }>> = {
  wakeUp: Sun,
  workout: Dumbbell,
  study: BookOpen,
  journal: PenTool,
  hardTask: Briefcase
};

const RULE_ICONS_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  CheckCircle2,
  Award,
  AlertOctagon
};

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  userProfile,
  settings,
  currentCycle = null,
  onUpdateCycle,
  onUpdateUserProfile,
  onUpdateSettings,
  onOpenPaymentModal,
  onOpenAuthModal,
  onQuickLogin,
  onLogout,
  onResetData,
  onExportData,
  onNavigateToAdmin,
  onNavigateToBootcamp,
  onNavigateToGoals,
  featureFlags = null,
  onReplayTour,
  onShowToast
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('account');
  const [navDirection, setNavDirection] = useState<number>(0);
  const [expandedHabitKey, setExpandedHabitKey] = useState<HabitKey | string | null>('wakeUp');
  const [customHabitTitle, setCustomHabitTitle] = useState(currentCycle?.customHabitTitle ?? '');
  const [customHabitSubtitle, setCustomHabitSubtitle] = useState(currentCycle?.customHabitSubtitle ?? '');

  React.useEffect(() => {
    setCustomHabitTitle(currentCycle?.customHabitTitle ?? '');
    setCustomHabitSubtitle(currentCycle?.customHabitSubtitle ?? '');
  }, [currentCycle?.id, currentCycle?.customHabitTitle, currentCycle?.customHabitSubtitle]);

  const themeConfig = BUSHIDO_CRIMSON_THEME;
  const currentCutoff = userProfile.nightOwlCutoffHour ?? settings.nightOwlCutoffHour ?? 4;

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

  let vipDaysRemaining = 0;
  if (userProfile.isVip && userProfile.vipExpiresAt) {
    const todayStr = new Date().toISOString().split('T')[0];
    const expiryStr = userProfile.vipExpiresAt.split('T')[0];
    vipDaysRemaining = Math.max(0, daysBetween(todayStr, expiryStr));
  }

  const cutoffHoursList = [
    { hour: 2, label: `تا ${toPersianDigits(2)}:۰۰ بامداد` },
    { hour: 3, label: `تا ${toPersianDigits(3)}:۰۰ بامداد` },
    { hour: 4, label: `تا ${toPersianDigits(4)}:۰۰ بامداد (پیش‌فرض)` },
    { hour: 5, label: `تا ${toPersianDigits(5)}:۰۰ بامداد` },
    { hour: 6, label: `تا ${toPersianDigits(6)}:۰۰ صبح` }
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
      className="space-y-5 sm:space-y-6 animate-in fade-in duration-200 select-none touch-pan-y w-full max-w-5xl mx-auto" 
      dir="rtl"
    >
      {/* Level 1 Hero Section Header */}
      <div className="w-full max-w-full surface-z1 border-standard radius-modal p-4 sm:p-5 shadow-subtle">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div 
              className="w-11 h-11 sm:w-12 sm:h-12 radius-card surface-z2 flex items-center justify-center text-role-secondary shadow-xs shrink-0 select-none pointer-events-none"
            >
              <Menu className="w-5 h-5 sm:w-6 sm:h-6 text-role-secondary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-role-primary">
                مرکز تنظیمات و خدمات سامورایی
              </h1>
              <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
                مدیریت حساب، اشتراک VIP، راهنمای عادات، پشتیبانی و پایگاه داده
              </p>
            </div>
          </div>

          {/* User Status Chip */}
          {userProfile.isVip ? (
            <span className="bg-amber-subtle border border-amber-subtle text-amber px-3 py-1 radius-capsule text-xs font-black flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0">
              <Crown className="w-3.5 h-3.5 text-amber" />
              <span>VIP</span>
            </span>
          ) : (
            <span className="surface-z2 text-role-muted px-2.5 py-1 radius-capsule text-xs font-bold whitespace-nowrap shrink-0">
              طرح استاندارد
            </span>
          )}
        </div>
      </div>

      {onNavigateToGoals && isFeatureEnabled(featureFlags, 'goals') && (
        <button
          type="button"
          onClick={onNavigateToGoals}
          className="w-full surface-z1 border-standard radius-modal p-4 sm:p-5 shadow-subtle text-right cursor-pointer transition hover:surface-z2 focus-ring-tactical"
          id="more-tab-goals-entry"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-3">
              <div className="w-10 h-10 radius-component surface-z2 border-standard flex items-center justify-center shrink-0">
                <Target className="w-5 h-5 text-zinc-300" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-role-primary">اهداف</h2>
                <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
                  تعهدهای دوره‌ای جدا از خانه — فهرست، ساخت و مرور پایان
                </p>
              </div>
            </div>
            <span className="surface-z2 border-standard text-role-secondary px-2.5 py-1 radius-capsule text-micro font-bold whitespace-nowrap shrink-0 cursor-default select-none pointer-events-none">
              هسته
            </span>
          </div>
        </button>
      )}

      {onNavigateToBootcamp && (
        <button
          type="button"
          onClick={onNavigateToBootcamp}
          className="w-full surface-z1 border-standard radius-modal p-4 sm:p-5 shadow-subtle text-right cursor-pointer transition hover:surface-z2 focus-ring-tactical"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-role-primary">راهنمای انضباط ماهانه</h2>
              <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
                برنامهٔ اجرایی دیجیتال با اشتراک ماهانه — روز اول برای همه باز است
              </p>
            </div>
            <span className="bg-crimson-subtle border border-crimson-subtle text-crimson px-2.5 py-1 radius-capsule text-micro font-black whitespace-nowrap shrink-0">
              ماهانه
            </span>
          </div>
        </button>
      )}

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
          {/* Section 1: Account & VIP Membership */}
          {activeSection === 'account' && (
            <ProfileAccountSection
              userProfile={userProfile}
              vipDaysRemaining={vipDaysRemaining}
              isLoggedIn={isLoggedIn}
              onOpenPaymentModal={onOpenPaymentModal}
              onOpenAuthModal={onOpenAuthModal}
              onLogout={onLogout}
              onNavigateToAdmin={onNavigateToAdmin}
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
              onExportData={onExportData}
              onResetData={onResetData}
              showNotice={showNotice}
            />
          )}

          {/* Section 3: Habit Philosophies & Guidelines */}
          {activeSection === 'habits' && (
            <ProfileHabitsSection
              currentCycle={currentCycle}
              onUpdateCycle={onUpdateCycle}
              expandedHabitKey={expandedHabitKey}
              setExpandedHabitKey={setExpandedHabitKey}
              onReplayTour={onReplayTour}
              customHabitTitle={customHabitTitle}
              setCustomHabitTitle={setCustomHabitTitle}
              customHabitSubtitle={customHabitSubtitle}
              setCustomHabitSubtitle={setCustomHabitSubtitle}
              featureFlags={featureFlags}
              showNotice={showNotice}
            />
          )}

          {/* Section 4: Support & Contact Channels */}
          {activeSection === 'support' && (
            <ProfileSupportSection />
          )}
        </motion.div>
      </AnimatePresence>

      <p
        className="mt-6 mb-2 text-center text-micro font-mono text-role-muted select-none pointer-events-none cursor-default"
        dir="ltr"
        data-testid="bushido-build-stamp"
        title="شناسهٔ ساخت فعلی کلاینت"
      >
        build {APP_BUILD_ID}
      </p>
    </div>
  );
};
