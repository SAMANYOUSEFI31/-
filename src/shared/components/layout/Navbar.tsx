import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { popoverMotion } from '../../motion/presets';
import { Cycle, CycleMetrics, SystemSettings, UserProfile } from '../../../types';
import { toPersianDigits } from '../../utils/numberUtils';
import { haptics } from '../../../utils/haptics';
import { soundFX } from '../../../utils/audioEffects';
import { 
  Swords, 
  LayoutDashboard, 
  Archive, 
  Menu, 
  Flame, 
  AlertTriangle, 
  ChevronDown,
  Crown,
  ShieldCheck,
  Plus,
  Trash2,
  User,
  X,
  Target
} from 'lucide-react';
import { NavbarStatusControls, NavbarRailStreak, NavbarRailAccount } from './navbar/NavbarStatusControls';
import { NavbarStreakInfoModal } from './navbar/NavbarStreakInfoModal';
import { NavbarMobileNav } from './navbar/NavbarMobileNav';
import { NavbarNavRail } from './navbar/NavbarNavRail';
import { PageContainer } from './PageContainer';
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass';
import { useNavRailExpanded } from '../../hooks/useNavRailExpanded';
import { prefersBottomNavigation, prefersNavigationRail } from '../../layout/windowSizeClass';
import { BushidoLogo } from '../brand/BushidoLogo';
import { isFeatureEnabled, type FeatureFlags } from '../../../config/featureFlags';

interface NavbarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  cycles: Cycle[];
  currentCycle: Cycle;
  onSelectCycle: (cycle: Cycle) => void;
  metrics: CycleMetrics;
  incompleteUnresolvedCount?: number;
  settings: SystemSettings;
  userProfile: UserProfile;
  featureFlags?: FeatureFlags | null;
  onOpenPaymentModal: () => void;
  onOpenAuthModal: () => void;
  onOpenIncompleteAutopsy?: () => void;
  onOpenNewCycleModal?: () => void;
  onDeleteCycle?: (cycleId: string) => void;
}

const NavbarComponent: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  cycles,
  currentCycle,
  onSelectCycle,
  metrics,
  incompleteUnresolvedCount,
  settings,
  userProfile,
  featureFlags = null,
  onOpenPaymentModal,
  onOpenAuthModal,
  onOpenIncompleteAutopsy,
  onOpenNewCycleModal,
  onDeleteCycle
}) => {
  const displayedIncompleteCount = incompleteUnresolvedCount !== undefined ? incompleteUnresolvedCount : metrics.incompleteUnresolvedCount;
  const shouldReduceMotion = useReducedMotion();
  const sizeClass = useWindowSizeClass();
  const showBottomNav = prefersBottomNavigation(sizeClass);
  const showNavRail = prefersNavigationRail(sizeClass);
  const railSizeClass = sizeClass === 'medium' || sizeClass === 'expanded' ? sizeClass : 'expanded';
  const [railExpanded, , toggleRailExpanded] = useNavRailExpanded(railSizeClass);
  const goalsEnabled = isFeatureEnabled(featureFlags, 'goals');
  const [isCycleDropdownOpen, setIsCycleDropdownOpen] = useState(false);
  const [confirmDeleteCycleId, setConfirmDeleteCycleId] = useState<string | null>(null);
  const [showStreakInfo, setShowStreakInfo] = useState(false);

  // ADR-018 revised: docked/flat desktop chrome; rail width from dataset only
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (showNavRail) {
      root.dataset.shellChrome = 'docked';
      root.dataset.railExpanded = railExpanded ? 'true' : 'false';
    } else {
      root.dataset.shellChrome = 'compact';
      delete root.dataset.railExpanded;
    }
    return () => {
      delete root.dataset.shellChrome;
      delete root.dataset.railExpanded;
    };
  }, [showNavRail, railExpanded]);

  const cycleDropdownButtonRef = useRef<HTMLButtonElement>(null);
  const cycleDropdownPanelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const currentCycleItemRef = useRef<HTMLButtonElement | null>(null);
  const firstCycleItemRef = useRef<HTMLButtonElement | null>(null);
  const wasDropdownOpenRef = useRef(false);

  // Focus current or first cycle item when dropdown opens, and return focus to trigger on close
  useEffect(() => {
    if (isCycleDropdownOpen) {
      wasDropdownOpenRef.current = true;
      const timer = setTimeout(() => {
        if (currentCycleItemRef.current) {
          currentCycleItemRef.current.focus();
        } else if (firstCycleItemRef.current) {
          firstCycleItemRef.current.focus();
        }
      }, 40);
      return () => clearTimeout(timer);
    } else if (wasDropdownOpenRef.current) {
      wasDropdownOpenRef.current = false;
      cycleDropdownButtonRef.current?.focus();
    }
  }, [isCycleDropdownOpen]);

  // Accessible dismissal on Escape, Tab containment & Native Non-Passive Touch Ghost-Click Prevention
  useEffect(() => {
    if (!isCycleDropdownOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsCycleDropdownOpen(false);
        setConfirmDeleteCycleId(null);
        cycleDropdownButtonRef.current?.focus();
        return;
      }

      if (e.key === 'Tab' && cycleDropdownPanelRef.current) {
        const focusable = cycleDropdownPanelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length > 0) {
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }

      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && cycleDropdownPanelRef.current) {
        const focusable = Array.from(
          cycleDropdownPanelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length > 0) {
          e.preventDefault();
          const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
          if (e.key === 'ArrowDown') {
            const nextIndex = currentIndex < focusable.length - 1 ? currentIndex + 1 : 0;
            focusable[nextIndex].focus();
          } else {
            const prevIndex = currentIndex > 0 ? currentIndex - 1 : focusable.length - 1;
            focusable[prevIndex].focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    const backdropEl = backdropRef.current;
    if (backdropEl) {
      const handleNativeTouchStart = (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
      };

      const handleNativeTouchEnd = (e: TouchEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsCycleDropdownOpen(false);
        setConfirmDeleteCycleId(null);
      };

      const handleNativeClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsCycleDropdownOpen(false);
        setConfirmDeleteCycleId(null);
      };

      backdropEl.addEventListener('touchstart', handleNativeTouchStart, { passive: false });
      backdropEl.addEventListener('touchend', handleNativeTouchEnd, { passive: false });
      backdropEl.addEventListener('click', handleNativeClick);

      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        backdropEl.removeEventListener('touchstart', handleNativeTouchStart);
        backdropEl.removeEventListener('touchend', handleNativeTouchEnd);
        backdropEl.removeEventListener('click', handleNativeClick);
      };
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCycleDropdownOpen]);

  // Compact bottom nav: Goals is a 4th tab when flag is on (Saman D2 decision خ.۲).
  // «بیشتر» still hosts secondary shortcuts (including a Goals shortcut for coexistence).
  const goalsTab = { id: 'goals', label: 'اهداف', shortLabel: 'اهداف', icon: Target };
  const mainTabs = goalsEnabled
    ? [
        { id: 'battlefield', label: 'میدان نبرد', shortLabel: 'نبرد', icon: Swords },
        { id: 'dashboard', label: 'اتاق فرماندهی', shortLabel: 'فرمان', icon: LayoutDashboard },
        goalsTab,
        { id: 'profile', label: 'بیشتر', shortLabel: 'بیشتر', icon: Menu },
      ]
    : [
        { id: 'battlefield', label: 'میدان نبرد', shortLabel: 'نبرد', icon: Swords },
        { id: 'dashboard', label: 'اتاق فرماندهی', shortLabel: 'فرمان', icon: LayoutDashboard },
        { id: 'profile', label: 'بیشتر', shortLabel: 'بیشتر', icon: Menu },
      ];

  // Medium/expanded rail uses the same destinations (Goals when flag is on).
  const railTabs = mainTabs;

  const handleTabClick = (tabId: string) => {
    if (tabId !== activeTab) {
      haptics.lightTap();
      window.scrollTo({ top: 0, behavior: 'instant' });
      onSelectTab(tabId);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Mobile Bottom Bar Horizontal Swipe Handler (Ergonomic 1-hand swipe between primary tabs)
  const bottomNavTouchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const handleBottomNavTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (touch) {
      bottomNavTouchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }
  };

  const handleBottomNavTouchEnd = (e: React.TouchEvent) => {
    if (!bottomNavTouchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - bottomNavTouchStartRef.current.x;
    const deltaY = touch.clientY - bottomNavTouchStartRef.current.y;
    const elapsed = Date.now() - bottomNavTouchStartRef.current.time;
    bottomNavTouchStartRef.current = null;

    // Strict intentional threshold for bottom bar swipe:
    // 1. Vector slope: deltaX dominates deltaY (slope > 1.25)
    // 2. Clear movement >= 35px or quick flick >= 25px within 300ms
    const isQuickFlick = elapsed < 300 && Math.abs(deltaX) >= 25;
    const isStandardSwipe = Math.abs(deltaX) >= 35;

    if ((isStandardSwipe || isQuickFlick) && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
      const tabOrder = goalsEnabled
        ? ['battlefield', 'dashboard', 'goals', 'profile']
        : ['battlefield', 'dashboard', 'profile'];
      const currentCanonicalTab =
        activeTab === 'cycle' ? 'dashboard' :
        (activeTab === 'settings' || activeTab === 'habits' || activeTab === 'support') ? 'profile' :
        (activeTab === 'court' || activeTab === 'database') ? 'dashboard' :
        activeTab === 'goals' ? 'goals' :
        activeTab;

      const currentIndex = tabOrder.indexOf(currentCanonicalTab);
      if (currentIndex !== -1) {
        if (deltaX < 0) {
          // Swipe Left -> Next Tab in RTL (battlefield -> dashboard -> profile)
          if (currentIndex < tabOrder.length - 1) {
            handleTabClick(tabOrder[currentIndex + 1]);
          }
        } else {
          // Swipe Right -> Prev Tab in RTL (profile -> dashboard -> battlefield)
          if (currentIndex > 0) {
            handleTabClick(tabOrder[currentIndex - 1]);
          }
        }
      }
    }
  };

  const currentCycleIndex = currentCycle 
    ? cycles.findIndex(c => c.id === currentCycle.id)
    : -1;

  const cycleTitleDisplay = currentCycle 
    ? `چرخه ${toPersianDigits(currentCycleIndex >= 0 ? currentCycleIndex + 1 : 1)}`
    : 'تعریف چرخه';

  const cycleNumberDisplay = currentCycle
    ? toPersianDigits(currentCycleIndex >= 0 ? currentCycleIndex + 1 : 1)
    : '+';
  // ADR-030 §3: on medium+ the hub lives at the top of the rail; one switcher, two placements.
  const inRail = showNavRail;
  const cycleSwitcher = (
      <div className={`relative min-w-0 z-50 ${inRail ? 'w-full' : ''}`}>
        <button 
          ref={cycleDropdownButtonRef}
          type="button"
          onClick={() => setIsCycleDropdownOpen(!isCycleDropdownOpen)}
          aria-expanded={isCycleDropdownOpen}
          aria-haspopup="true"
          aria-label={`انتخاب چرخه، چرخه فعلی: ${currentCycle ? currentCycle.title : 'تعریف نشده'}`}
          className={`h-8 sm:h-9 min-w-[44px] surface-z1 hover:surface-z2 active:surface-z3 border-subtle radius-component px-2 sm:px-2.5 text-xs text-role-primary inline-flex items-center gap-1 sm:gap-1.5 transition cursor-pointer shrink-0 touch-manipulation relative z-50 focus-ring-tactical ${
            inRail ? 'w-full justify-center' : 'justify-center'
          } ${inRail && railExpanded ? 'sm:justify-between' : ''}`}
        >
          <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 radius-capsule shrink-0 ${currentCycle ? 'bg-emerald' : 'bg-amber'}`}></span>
          <span className="font-bold whitespace-nowrap text-[11px] sm:text-xs">
            {inRail && !railExpanded ? cycleNumberDisplay : cycleTitleDisplay}
          </span>
          {!inRail || railExpanded ? <ChevronDown className="w-3 h-3 text-role-muted shrink-0" /> : null}
        </button>

        <AnimatePresence>
        {isCycleDropdownOpen && (
          <motion.div 
            key="cycle-popover"
            ref={cycleDropdownPanelRef}
            role="region"
            aria-label="چرخه‌ها"
            {...popoverMotion(Boolean(shouldReduceMotion))}
            style={{ transformOrigin: 'top right' }}
            className="absolute right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] surface-z3 border-subtle radius-modal shadow-dropdown overflow-hidden z-50"
          >
            <div className="px-3.5 py-2.5 text-[10px] text-role-secondary font-bold border-b border-subtle flex items-center justify-between surface-z2">
              <span>چرخه‌ها</span>
              <span className="text-role-muted font-mono">{toPersianDigits(cycles.length)}</span>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-subtle p-1">
              {cycles.length === 0 ? (
                <div className="p-3 text-center text-xs text-role-secondary">
                  چرخه‌ای تعریف نشده است.
                </div>
              ) : (
                cycles.map((c, idx) => {
                  const isCurrent = currentCycle && c.id === currentCycle.id;
                  const isConfirming = confirmDeleteCycleId === c.id;

                  return (
                    <div
                      key={c.id}
                      className={`w-full p-1 min-h-[44px] flex items-center justify-between gap-1.5 transition radius-component ${
                        isCurrent ? 'surface-z2' : 'hover:surface-z2'
                      }`}
                    >
                      {/* Native button for Cycle selection */}
                      <button
                        ref={isCurrent ? currentCycleItemRef : (idx === 0 ? firstCycleItemRef : undefined)}
                        type="button"
                        onClick={() => {
                          onSelectCycle(c);
                          setIsCycleDropdownOpen(false);
                          setConfirmDeleteCycleId(null);
                          cycleDropdownButtonRef.current?.focus();
                        }}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`flex-1 min-h-[38px] px-2.5 py-1.5 text-xs radius-control flex items-center gap-2 text-right transition cursor-pointer touch-manipulation focus-ring-tactical ${
                          isCurrent ? 'text-emerald font-bold surface-z2' : 'text-role-secondary hover:text-role-primary'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 radius-capsule shrink-0 ${isCurrent ? 'bg-emerald' : 'bg-text-muted'}`} />
                        <span className="truncate flex-1">{c.title}</span>
                        {c.isArchived && (
                          <span className="text-[9px] surface-z1 text-role-muted px-1.5 py-0.5 radius-badge shrink-0">
                            بایگانی
                          </span>
                        )}
                        {isCurrent && (
                          <span className="sr-only">(چرخه فعال)</span>
                        )}
                      </button>

                      {/* Separate Delete Action - NOT nested inside Cycle button */}
                      {onDeleteCycle && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteCycleClick(e, c.id)}
                          className={`p-2 min-h-[38px] min-w-[38px] radius-control text-xs shrink-0 flex items-center justify-center touch-manipulation focus-ring-tactical ${
                            isConfirming 
                              ? 'btn-contract-danger font-black px-2 py-1 shadow-subtle animate-pulse motion-reduce:animate-none' 
                              : 'btn-contract-danger-ghost'
                          }`}
                          aria-label={isConfirming ? `تایید حذف قطعی چرخه ${c.title}` : `حذف چرخه ${c.title}`}
                          title={isConfirming ? 'کلیک مجدد برای حذف قطعی' : 'حذف این چرخه'}
                        >
                          {isConfirming ? (
                            <span className="text-[10px] whitespace-nowrap leading-none">تایید حذف؟</span>
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          
            <div className="p-2.5 border-t border-subtle space-y-2 surface-z2">
              {onOpenNewCycleModal && (
                <button
                  type="button"
                  onClick={() => {
                    setIsCycleDropdownOpen(false);
                    setConfirmDeleteCycleId(null);
                    onOpenNewCycleModal();
                  }}
                  className="btn-contract-primary w-full py-2.5 min-h-[44px] px-3 radius-component text-xs font-bold flex items-center justify-center gap-1.5 shadow-subtle touch-manipulation focus-ring-tactical"
                >
                  <Plus className="w-4 h-4" />
                  <span>چرخهٔ تازه</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsCycleDropdownOpen(false);
                  setConfirmDeleteCycleId(null);
                  onSelectTab('archives');
                }}
                className="btn-contract-secondary w-full py-2.5 min-h-[44px] px-3 radius-component text-xs font-bold flex items-center justify-center gap-1.5 touch-manipulation focus-ring-tactical"
              >
                <Archive className="w-3.5 h-3.5 text-role-muted" />
                <span>بایگانی چرخه‌ها</span>
              </button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
  );

  const handleDeleteCycleClick = (e: React.MouseEvent, cycleId: string) => {
    e.stopPropagation();
    if (confirmDeleteCycleId === cycleId) {
      soundFX.playSlash();
      if (onDeleteCycle) {
        onDeleteCycle(cycleId);
      }
      setConfirmDeleteCycleId(null);
    } else {
      setConfirmDeleteCycleId(cycleId);
    }
  };

  return (
    <>
      {/* Click-Eater Backdrop: Intercepts all clicks outside the dropdown and prevents unwanted interaction with underlying habits/buttons */}
      {isCycleDropdownOpen && (
        <div 
          ref={backdropRef}
          className="fixed inset-0 z-40 surface-backdrop-dropdown backdrop-blur-[1px] select-none cursor-default touch-none"
          aria-hidden="true"
        />
      )}

      {/* Top Hub Bar — compact only. On medium+ the hub lives at the top of the rail (ADR-030 §3). */}
      {!showNavRail && (
      <header 
        id="top-hub-bar"
        className="sticky top-0 z-40 surface-shell pt-safe select-none"
        style={{ borderBottom: '1px solid var(--color-border-muted)' }}
        dir="rtl"
      >
        <div>
        <PageContainer padding="hub" className="top-hub-titlebar-content relative">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-4">
            
            {/* Brand & Cycle Switcher */}
            <div className="flex items-center gap-2 sm:gap-3.5 min-w-0 shrink">
              <button
                type="button"
                onClick={() => handleTabClick('battlefield')}
                aria-label="میدان نبرد - بازگشت به صفحه اصلی"
                className="inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer focus-ring-tactical radius-component text-right leading-none"
              >
                {/* logo-min = 32px; clear-space handled by fixed hub height */}
                <BushidoLogo
                  variant="mark-white"
                  size={32}
                  className="h-8 sm:h-9"
                  decorative
                />
                <div className="hidden sm:block select-none pointer-events-none text-right">
                  <span className="font-black text-xs sm:text-sm text-role-primary tracking-tight block truncate leading-none">
                    بوشیدو
                  </span>
                  <span className="text-[9px] text-role-muted font-mono hidden md:block mt-0.5">
                    BUSHIDO OS
                  </span>
                </div>
              </button>

              {cycleSwitcher}
            </div>

            {/* Primary destinations live in Bottom Nav (compact) or Nav Rail (medium+) — hub stays status-only */}
            <NavbarStatusControls
              activeTab={activeTab}
              displayedIncompleteCount={displayedIncompleteCount}
              metrics={metrics}
              onOpenAuthModal={onOpenAuthModal}
              onOpenIncompleteAutopsy={onOpenIncompleteAutopsy}
              onOpenPaymentModal={onOpenPaymentModal}
              onSelectTab={onSelectTab}
              setShowStreakInfo={setShowStreakInfo}
              userProfile={userProfile}
            />
          </div>
        </PageContainer>
        </div>
      </header>
      )}

      <NavbarStreakInfoModal open={showStreakInfo} setShowStreakInfo={setShowStreakInfo} />

      {showBottomNav && (
        <NavbarMobileNav
          activeTab={activeTab}
          displayedIncompleteCount={displayedIncompleteCount}
          handleBottomNavTouchEnd={handleBottomNavTouchEnd}
          handleBottomNavTouchStart={handleBottomNavTouchStart}
          handleTabClick={handleTabClick}
          mainTabs={mainTabs}
          metrics={metrics}
          shouldReduceMotion={shouldReduceMotion}
          userProfile={userProfile}
        />
      )}

      {showNavRail && (sizeClass === 'medium' || sizeClass === 'expanded') && (
        <NavbarNavRail
          activeTab={activeTab}
          displayedIncompleteCount={displayedIncompleteCount}
          handleTabClick={handleTabClick}
          mainTabs={railTabs}
          metrics={metrics}
          sizeClass={sizeClass}
          userProfile={userProfile}
          railExpanded={railExpanded}
          onToggleRailExpanded={toggleRailExpanded}
          hub={
            <div id="top-hub-bar" className="flex flex-col gap-2 w-full">
              <button
                type="button"
                onClick={() => handleTabClick('battlefield')}
                aria-label="میدان نبرد - بازگشت به صفحه اصلی"
                className={`h-10 w-full inline-flex items-center gap-2 px-1.5 cursor-pointer focus-ring-tactical radius-component leading-none ${
                  railExpanded ? 'justify-start' : 'justify-center'
                }`}
              >
                <BushidoLogo variant="mark-white" size={28} className="h-7 shrink-0" decorative />
                {railExpanded ? (
                  <span className="font-black text-sm text-role-primary tracking-tight truncate">بوشیدو</span>
                ) : null}
              </button>
              {cycleSwitcher}
              <NavbarRailStreak
                pureStreak={metrics.pureStreak}
                expanded={railExpanded}
                onOpen={() => setShowStreakInfo(true)}
              />
            </div>
          }
          account={
            <NavbarRailAccount
              expanded={railExpanded}
              activeTab={activeTab}
              userProfile={userProfile}
              onOpenAuthModal={onOpenAuthModal}
              onOpenPaymentModal={onOpenPaymentModal}
              onSelectTab={onSelectTab}
            />
          }
        />
      )}

    </>
  );
};

export const Navbar = React.memo(NavbarComponent);
