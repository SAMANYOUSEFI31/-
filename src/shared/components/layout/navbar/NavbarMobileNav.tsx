import React from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../utils/numberUtils';
import { haptics } from '../../../../utils/haptics';
import { soundFX } from '../../../../utils/audioEffects';
import {
  Swords, LayoutDashboard, Archive, Menu, Flame, AlertTriangle, ChevronDown,
  Crown, ShieldCheck, Plus, Trash2, User, X
} from 'lucide-react';

export interface NavbarMobileNavProps {
  [key: string]: any;
}

/** Compact-only floating bottom capsule. Hidden for medium/expanded (Navigation Rail). */
export const NavbarMobileNav: React.FC<NavbarMobileNavProps> = ({
  activeTab,
  displayedDebtCount,
  handleBottomNavTouchEnd,
  handleBottomNavTouchStart,
  handleTabClick,
  mainTabs,
  metrics,
  shouldReduceMotion,
  userProfile
}) => (
  <>
      <LayoutGroup id="mobileBottomNavGroup">
        <div 
          className="bushido-bottom-nav fixed bottom-0 left-0 right-0 z-40 pointer-events-none flex justify-center px-3 sm:px-4 pb-safe mb-2.5 sm:mb-3 select-none"
          data-layout-region="bottom-nav"
          dir="rtl"
        >
          <nav 
            className="pointer-events-auto w-full max-w-sm sm:max-w-md surface-shell border-subtle shadow-dropdown radius-capsule p-1.5 touch-pan-x"
            aria-label="ناوبری اصلی همراه"
            onTouchStart={handleBottomNavTouchStart}
            onTouchEnd={handleBottomNavTouchEnd}
          >
            <div className="grid grid-cols-3 relative h-12 items-center gap-1">
              {mainTabs.map(tab => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const hasDebtAlert = tab.id === 'battlefield' && displayedDebtCount > 0;
                const hasMilestoneAlert = tab.id === 'profile' && !userProfile.isVip && (metrics.elapsedDays >= 30 || metrics.pureStreak >= 7);

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabClick(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`h-full min-h-[44px] min-w-[44px] w-full flex flex-col items-center justify-center relative cursor-pointer z-10 transition-colors touch-manipulation radius-capsule focus-ring-tactical ${
                      isActive
                        ? 'font-bold text-crimson'
                        : 'text-role-secondary hover:text-role-primary active:scale-95'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId={shouldReduceMotion ? undefined : "activeTabIndicator"}
                        layout={shouldReduceMotion ? false : "position"}
                        className="absolute inset-0 radius-capsule surface-z2 border-none pointer-events-none shadow-xs"
                        transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 450, damping: 35, mass: 0.7 }}
                      />
                    )}

                    <div className="relative flex items-center justify-center">
                      <Icon 
                        className={`w-5 h-5 relative z-10 transition-colors motion-fast ${isActive ? 'text-crimson' : 'text-role-secondary'}`} 
                      />

                      {hasDebtAlert && !isActive && (
                        <>
                          <span 
                            className="w-2 h-2 radius-capsule bg-debt animate-ping motion-reduce:animate-none absolute -top-0.5 -right-1 z-20" 
                            aria-hidden="true" 
                          />
                          <span className="sr-only">
                            ({toPersianDigits(displayedDebtCount)} بدهی باز)
                          </span>
                        </>
                      )}

                      {hasMilestoneAlert && !isActive && (
                        <>
                          <span 
                            className="w-2 h-2 radius-capsule bg-amber animate-pulse motion-reduce:animate-none absolute -top-0.5 -right-1 z-20 shadow-subtle" 
                            aria-hidden="true" 
                          />
                          <span className="sr-only">
                            (نقطه عطف جدید در دسترس است)
                          </span>
                        </>
                      )}
                    </div>

                    <span 
                      className={`h-3.5 text-[10px] sm:text-[10.5px] tracking-tight mt-0.5 leading-none whitespace-nowrap relative z-10 transition-colors motion-fast flex items-center justify-center ${isActive ? 'text-crimson font-black' : 'text-role-secondary'}`}
                    >
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </LayoutGroup>
  </>
);
