import React from 'react';
import { Dialog } from '../../overlay/Dialog';
import { toPersianDigits } from '../../../utils/numberUtils';
import { Flame, X } from 'lucide-react';

export interface NavbarStreakInfoModalProps {
  open: boolean;
  setShowStreakInfo: (v: boolean) => void;
}

export const NavbarStreakInfoModal: React.FC<NavbarStreakInfoModalProps> = ({
  open,
  setShowStreakInfo,
}) => (
  <Dialog
    open={open}
    onClose={() => setShowStreakInfo(false)}
    size="sm"
    titleId="streak-info-modal-title"
    descriptionId="streak-info-modal-desc"
    panelClassName="p-5 sm:p-6 space-y-4 overflow-hidden"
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
        روزهای متوالی با حداقل امتیاز استاندارد ({toPersianDigits(8)} از {toPersianDigits(10)}). روز ناقص زنجیره را قطع می‌کند — تعمیر مصنوعی وجود ندارد.
      </p>
    </div>
    <button
      type="button"
      onClick={() => setShowStreakInfo(false)}
      className="btn-contract-primary w-full min-h-[44px] radius-component font-bold text-xs sm:text-sm shadow-subtle focus-ring-tactical touch-manipulation shrink-0"
    >
      متوجه شدم
    </button>
  </Dialog>
);
