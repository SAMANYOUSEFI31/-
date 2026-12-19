import React from 'react';
import { Dialog } from '../../overlay/Dialog';
import { toPersianDigits } from '../../../../../shared/utils/numberUtils';
import { Flame, X } from 'lucide-react';

import { Button } from '../../../../design-system';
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
    <Button variant="ghost"
      type="button"
      onClick={() => setShowStreakInfo(false)}
      className="absolute top-3 end-3 w-11 h-11 min-w-11 min-h-11 flex items-center justify-center radius-control shrink-0 touch-manipulation focus-ring-tactical"
      title="بستن"
      aria-label="بستن"
    >
      <X className="w-5 h-5" />
    </Button>
    <div className="flex flex-col items-center justify-center text-center space-y-3 pb-1 overflow-y-auto overscroll-contain flex-1 min-h-0">
      <div className="w-12 h-12 radius-control bg-streak-subtle flex items-center justify-center border border-streak-subtle shadow-raised shrink-0">
        <Flame className="w-6 h-6 text-streak fill-current animate-flame-flicker" />
      </div>
      <h3 id="streak-info-modal-title" className="font-bold text-base text-role-primary">
        زنجیرهٔ این چرخه
      </h3>
      <p id="streak-info-modal-desc" className="text-xs text-role-secondary leading-relaxed text-start md:text-center px-1">
        روزهای متوالی با حداقل امتیاز استاندارد ({toPersianDigits(8)} از {toPersianDigits(10)}). روز ناقص زنجیره را قطع می‌کند — تعمیر مصنوعی وجود ندارد.
      </p>
    </div>
    <Button variant="primary"
      type="button"
      onClick={() => setShowStreakInfo(false)}
      className="w-full min-h-11 radius-control font-bold text-sm shadow-raised focus-ring-tactical touch-manipulation shrink-0"
    >
      متوجه شدم
    </Button>
  </Dialog>
);
