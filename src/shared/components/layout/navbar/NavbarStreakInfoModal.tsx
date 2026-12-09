import React from 'react';
import { motion, AnimatePresence, LayoutGroup, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../utils/numberUtils';
import { haptics } from '../../../../utils/haptics';
import { soundFX } from '../../../../utils/audioEffects';
import {
  Swords, LayoutDashboard, Archive, Menu, Flame, AlertTriangle, ChevronDown,
  Crown, ShieldCheck, Plus, Trash2, User, X
} from 'lucide-react';

export interface NavbarStreakInfoModalProps {
  setShowStreakInfo: (v: boolean) => void;
}

export const NavbarStreakInfoModal: React.FC<NavbarStreakInfoModalProps> = ({
  setShowStreakInfo,
}) => (
        <div
          className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-md flex items-center justify-center p-3 sm:p-4 pt-safe overscroll-contain overflow-y-auto modal-overlay-resilient"
          dir="rtl"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowStreakInfo(false);
            }
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-labelledby="streak-info-modal-title"
            aria-describedby="streak-info-modal-desc"
            tabIndex={-1}
            className="surface-z3 border-standard radius-modal w-full max-w-sm p-5 sm:p-6 space-y-4 shadow-subtle animate-in zoom-in-95 motion-reduce:animate-none motion-fast relative my-auto focus:outline-none modal-dialog-resilient flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              type="button"
              onClick={() => setShowStreakInfo(false)}
              className="btn-contract-ghost absolute top-3 left-3 w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
              title="بستن"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex flex-col items-center justify-center text-center space-y-3 pb-1 overflow-y-auto overscroll-contain flex-1 min-h-0">
              <div className="w-12 h-12 radius-component bg-orange-subtle flex items-center justify-center border border-orange-subtle shadow-subtle shrink-0">
                <Flame className="w-6 h-6 text-orange fill-current animate-flame-flicker" />
              </div>
              <h3 id="streak-info-modal-title" className="font-bold text-base text-role-primary">
                زنجیره خالص (Pure Streak)
              </h3>
              <p id="streak-info-modal-desc" className="text-xs text-role-secondary leading-relaxed text-right md:text-center px-1">
                این شاخص نمایانگر روزهای متوالیِ موفق بدون شکست است. تنها با کسب حداقل امتیاز استاندارد ({toPersianDigits(8)} از {toPersianDigits(10)}) در هر روز، این زنجیره حفظ می‌شود.
              </p>
            </div>
            <button 
              type="button"
              onClick={() => setShowStreakInfo(false)}
              className="btn-contract-primary w-full min-h-[44px] radius-component font-bold text-xs sm:text-sm shadow-subtle focus-ring-tactical touch-manipulation shrink-0"
            >
              متوجه شدم
            </button>
          </div>
        </div>
);
