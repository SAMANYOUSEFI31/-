import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { popoverMotion } from '../../motion/presets';
import { Cycle, CycleMetrics, SystemSettings, UserProfile } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { haptics } from '../../../utils/haptics';
import { soundFX } from '../../../utils/audioEffects';
import { 
  Sunrise, 
  Mountain, 
  Archive, 
  Flame, 
  AlertTriangle, 
  ChevronDown,
  ShieldCheck,
  Plus,
  Trash2,
  User,
  X,
  Target
} from 'lucide-react';
import { NavbarStatusControls, NavbarRailStreak, NavbarRailPass } from './navbar/NavbarStatusControls';
import { NavbarStreakInfoModal } from './navbar/NavbarStreakInfoModal';
import { NavbarMobileNav } from './navbar/NavbarMobileNav';
import { NavbarNavRail } from './navbar/NavbarNavRail';
import { PageContainer } from './PageContainer';
import { useWindowSizeClass } from '../../hooks/useWindowSizeClass';
import { useNavRailExpanded } from '../../hooks/useNavRailExpanded';
import { prefersBottomNavigation, prefersNavigationRail } from '../../layout/windowSizeClass';
import { BushidoLogo } from '../brand/BushidoLogo';
import { isFeatureEnabled, type FeatureFlags } from '../../../../shared/config/featureFlags';

import { Button } from '../../../design-system';
import { hasUsablePass, resolveOfferStatus } from '../../../../shared/offer/entitlement';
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
  onOpenIncompleteAutopsy,
  onOpenNewCycleModal,
  onDeleteCycle
}) => {
  const hasPass = hasUsablePass(resolveOfferStatus(userProfile));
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

  const [showArchivedCycles, setShowArchivedCycles] = useState(false);
  useEffect(() => {
    if (!isCycleDropdownOpen) setShowArchivedCycles(false);
  }, [isCycleDropdownOpen]);
  const cycleDropdownButtonRef = useRef<HTMLButtonElement>(null);
  const cycleDropdownPanelRef = useRef<HTMLDivElement>(null);
  const [railPopoverPos, setRailPopoverPos] = useState<{ top: number; right: number; maxHeight: number } | null>(null);
  useLayoutEffect(() => {
    if (!isCycleDropdownOpen || !showNavRail) return;
    const place = () => {
      const btn = cycleDropdownButtonRef.current;
      const rail = btn?.closest('#bushido-nav-rail');
      if (!btn || !rail) return;
      const b = btn.getBoundingClientRect();
      const r = rail.getBoundingClientRect();
      const top = Math.max(8, b.top);
      setRailPopoverPos({ top, right: window.innerWidth - r.left + 8, maxHeight: window.innerHeight - top - 12 });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [isCycleDropdownOpen, showNavRail, railExpanded]);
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

  // ADR-048: three jobs and one labelled door to the account. Goals is a main tab when its flag
  // is on (Saman D2 decision خ.۲). «حساب» is the only way in: no second account or admin button.
  const goalsTab = { id: 'goals', label: 'اهداف', shortLabel: 'اهداف', icon: Target };
  const mainTabs = [
    { id: 'battlefield', label: 'میدان', shortLabel: 'میدان', icon: Sunrise },
    { id: 'dashboard', label: 'مسیر', shortLabel: 'مسیر', icon: Mountain },
    ...(goalsEnabled ? [goalsTab] : []),
    { id: 'profile', label: 'حساب', shortLabel: 'حساب', icon: User },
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
  const currentCycleIndex = currentCycle 
    ? cycles.findIndex(c => c.id === currentCycle.id)
    : -1;

  // An archived season is one the user put aside (ADR-046 §4): the list folds it, unless it is the
  // one on screen. The numbering above stays over all seasons.
  const listedCycles = showArchivedCycles
    ? cycles
    : cycles.filter(c => !c.isArchived || c.id === currentCycle?.id);
  const hiddenArchivedCount = cycles.length - listedCycles.length;

  const cycleTitleDisplay = currentCycle 
    ? `فصل ${toPersianDigits(currentCycleIndex >= 0 ? currentCycleIndex + 1 : 1)}`
    : 'تعریف فصل';

  const cycleNumberDisplay = currentCycle
    ? toPersianDigits(currentCycleIndex >= 0 ? currentCycleIndex + 1 : 1)
    : '+';
  // ADR-030 §3: on medium+ the hub lives at the top of the rail; one switcher, two placements.
  const inRail = showNavRail;
  // In the rail the popover opens beside the rail (portal, fixed), never inside its scroll box.
  const cyclePopover = (
        <AnimatePresence>
        {isCycleDropdownOpen && (
          <motion.div 
            key="cycle-popover"
            ref={cycleDropdownPanelRef}
            role="region"
            aria-label="فصل‌ها"
            {...popoverMotion(Boolean(shouldReduceMotion))}
            style={
              inRail && railPopoverPos
                ? {
                    transformOrigin: 'top right',
                    position: 'fixed',
                    top: railPopoverPos.top,
                    right: railPopoverPos.right,
                    maxHeight: railPopoverPos.maxHeight,
                    zIndex: 'var(--layer-dropdown)',
                  }
                : { transformOrigin: 'top right' }
            }
            className={`${inRail ? '' : 'layout-cycle-popover absolute z-20'} ds-menu flex flex-col w-72 sm:w-80 max-w-viewport-gutter overflow-hidden`}
          >
            <div className="px-4 py-2 text-xs text-role-secondary font-bold border-b border-subtle flex items-center justify-between surface-z2">
              <span>فصل‌ها</span>
              <span className="text-role-muted font-mono">{toPersianDigits(cycles.length)}</span>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-subtle p-1">
              {cycles.length === 0 ? (
                <div className="p-3 text-center text-xs text-role-secondary">
                  فصلی تعریف نشده است.
                </div>
              ) : (
                listedCycles.map((c, idx) => {
                  const isCurrent = currentCycle && c.id === currentCycle.id;
                  const isConfirming = confirmDeleteCycleId === c.id;

                  return (
                    <div
                      key={c.id}
                      className={`w-full p-1 min-h-11 flex items-center justify-between gap-2 transition radius-control ${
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
                        className={`flex-1 min-h-11 px-2 py-2 text-xs radius-control-sm flex items-center gap-2 text-start transition cursor-pointer touch-manipulation focus-ring-tactical ${
                          isCurrent ? 'text-success font-bold surface-z2' : 'text-role-secondary hover:text-role-primary'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 radius-pill shrink-0 ${isCurrent ? 'bg-success-bold' : 'bg-text-muted'}`} />
                        <span className="truncate flex-1">{c.title}</span>
                        {c.isArchived && (
                          <span className="text-xs surface-z1 text-role-muted px-2 py-0.5 radius-control-sm shrink-0">
                            بایگانی
                          </span>
                        )}
                        {isCurrent && (
                          <span className="sr-only">(فصل فعال)</span>
                        )}
                      </button>

                      {/* Separate Delete Action - NOT nested inside Cycle button */}
                      {onDeleteCycle && (
                        <Button
                          variant={isConfirming ? 'danger' : 'danger-ghost'}
                          type="button"
                          onClick={(e) => handleDeleteCycleClick(e, c.id)}
                          className="shrink-0"
                          aria-label={isConfirming ? `تایید حذف قطعی فصل ${c.title}` : `حذف فصل ${c.title}`}
                          title={isConfirming ? 'کلیک مجدد برای حذف قطعی' : 'حذف این فصل'}
                        >
                          {isConfirming ? (
                            <span className="text-xs whitespace-nowrap leading-none">تایید حذف؟</span>
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
              {hiddenArchivedCount > 0 ? (
                <Button
                  variant="ghost"
                  type="button"
                  id="cycle-menu-show-archived-btn"
                  className="w-full"
                  onClick={() => setShowArchivedCycles(true)}
                >
                  بایگانی ({toPersianDigits(hiddenArchivedCount)})
                </Button>
              ) : null}
            </div>
          
            <div className="p-2 border-t border-subtle space-y-2 surface-z2">
              {onOpenNewCycleModal && (
                <Button variant="primary"
                  type="button"
                  onClick={() => {
                    setIsCycleDropdownOpen(false);
                    setConfirmDeleteCycleId(null);
                    onOpenNewCycleModal();
                  }}
                  className="w-full"
                >
                  <Plus className="w-4 h-4" />
                  <span>فصل تازه</span>
                </Button>
              )}
              <Button variant="secondary"
                type="button"
                onClick={() => {
                  setIsCycleDropdownOpen(false);
                  setConfirmDeleteCycleId(null);
                  onSelectTab('archives');
                }}
                className="w-full"
              >
                <Archive className="w-3.5 h-3.5 text-role-muted" />
                <span>سوابق فصل‌ها</span>
              </Button>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
  );
  const cycleSwitcher = (
      <div className={inRail ? 'w-full' : 'flex'}>
        <button 
          ref={cycleDropdownButtonRef}
          type="button"
          onClick={() => setIsCycleDropdownOpen(!isCycleDropdownOpen)}
          aria-expanded={isCycleDropdownOpen}
          aria-haspopup="true"
          aria-label={`انتخاب فصل، فصل فعلی: ${currentCycle ? currentCycle.title : 'تعریف نشده'}`}
          data-placement={inRail ? 'rail' : undefined}
          data-expanded={inRail && railExpanded ? true : undefined}
          data-tone="default"
          className={`ds-hub-control focus-ring-tactical ${inRail ? '' : 'hit-y-44'}`}
        >
          {/* Active cycle = success dot; none = a quiet dot (amber is reserved for «روز پیشرو», ADR-039). */}
          <span className={`w-2 h-2 radius-pill shrink-0 ${currentCycle ? 'bg-success-bold' : 'bg-neutral-bold'}`} />
          {inRail ? (
            <span className={`font-bold whitespace-nowrap ${railExpanded ? 'flex-1 text-start' : ''}`}>{railExpanded ? cycleTitleDisplay : cycleNumberDisplay}</span>
          ) : (
            <>
              <span className="layout-hub-long font-bold whitespace-nowrap">{cycleTitleDisplay}</span>
              <span className="layout-hub-short font-bold">{cycleNumberDisplay}</span>
            </>
          )}
          {!inRail || railExpanded ? <ChevronDown className="ds-hub-control__caret" /> : null}
        </button>

        {inRail
          ? typeof document !== 'undefined'
            ? createPortal(cyclePopover, document.body)
            : null
          : cyclePopover}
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
          className="fixed inset-0 layer-sticky surface-backdrop-dropdown select-none cursor-default touch-none"
          aria-hidden="true"
        />
      )}

      {/* Top Hub Bar — compact only. On medium+ the hub lives at the top of the rail (ADR-030 §3). */}
      {!showNavRail && (
      <header 
        id="top-hub-bar"
        className="sticky top-0 layer-sticky surface-shell pt-safe select-none"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
        dir="rtl"
      >
        <div>
        <PageContainer padding="hub" className="top-hub-titlebar-content relative">
          <div className="layout-hub-row layout-hub-group flex flex-wrap items-center justify-between">
            
            {/* Brand & Cycle Switcher */}
            <div className="layout-hub-group flex items-center">
              <button
                type="button"
                onClick={() => handleTabClick('battlefield')}
                aria-label="بوشیدو، رفتن به میدان"
                className="layout-hub-control relative hit-y-44 inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95 focus-ring-tactical radius-control leading-none"
              >
                {/* logo-min = 32px; clear-space handled by fixed hub height */}
                <BushidoLogo
                  variant="mark-white"
                  size={32}
                  className="layout-hub-mark"
                  decorative
                />
              </button>

              {cycleSwitcher}
            </div>

            {/* Primary destinations live in Bottom Nav (compact) or Nav Rail (medium+) — hub stays status-only */}
            <NavbarStatusControls
              hasPass={hasPass}
              metrics={metrics}
              onOpenPaymentModal={onOpenPaymentModal}
              setShowStreakInfo={setShowStreakInfo}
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
          handleTabClick={handleTabClick}
          mainTabs={mainTabs}
          shouldReduceMotion={shouldReduceMotion}
        />
      )}

      {showNavRail && (sizeClass === 'medium' || sizeClass === 'expanded') && (
        <NavbarNavRail
          activeTab={activeTab}
          displayedIncompleteCount={displayedIncompleteCount}
          handleTabClick={handleTabClick}
          mainTabs={railTabs}
          sizeClass={sizeClass}
          railExpanded={railExpanded}
          onToggleRailExpanded={toggleRailExpanded}
          brand={
            <button
              type="button"
              onClick={() => handleTabClick('battlefield')}
              aria-label="بوشیدو، رفتن به میدان"
              className={`layout-nav-row w-full inline-flex items-center gap-2 px-2 cursor-pointer active:scale-95 focus-ring-tactical radius-control leading-none ${
                railExpanded ? 'justify-start' : 'justify-center'
              }`}
            >
              <BushidoLogo variant="mark-white" size={32} className="h-8 shrink-0" decorative />
              {railExpanded ? (
                <span className="font-bold text-sm text-role-primary truncate">بوشیدو</span>
              ) : null}
            </button>
          }
          hub={
            <div id="top-hub-bar" className="flex flex-col gap-2 w-full">
              {cycleSwitcher}
              <NavbarRailStreak
                pureStreak={metrics.pureStreak}
                expanded={railExpanded}
                onOpen={() => setShowStreakInfo(true)}
              />
            </div>
          }
          foot={hasPass ? null : <NavbarRailPass expanded={railExpanded} onOpenPaymentModal={onOpenPaymentModal} />}
        />
      )}

    </>
  );
};

export const Navbar = React.memo(NavbarComponent);
