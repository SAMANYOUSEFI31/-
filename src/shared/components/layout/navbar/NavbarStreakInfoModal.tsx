import React from 'react';
import { Dialog } from '../../overlay/Dialog';
import { Flame } from 'lucide-react';

import { Button, DialogActions, DialogBody, DialogHeader } from '../../../../design-system';
export interface NavbarStreakInfoModalProps {
  open: boolean;
  setShowStreakInfo: (v: boolean) => void;
}

/**
 * What the chain counts (dialog anatomy, ADR-039 §1). The rule is the engine's
 * (bushidoCalculations: consecutive standard days; a past day short of the four pillars, or a
 * day with no row, starts it again; today in progress keeps yesterday's chain).
 */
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
  >
    <div className="flex flex-col min-h-0" dir="rtl">
      <DialogHeader
        titleId="streak-info-modal-title"
        title="زنجیرهٔ این فصل"
        icon={<Flame aria-hidden="true" />}
      />
      <DialogBody id="streak-info-modal-desc" className="ds-confirm-body">
        <p>
          روزهای پشت‌سرهم با هر چهار پایه (روز استاندارد). روز گذشتهٔ ناقص یا ثبت‌نشده زنجیره را از نو شروع می‌کند؛ امروز تا وقتی باز است زنجیرهٔ دیروز را نگه می‌دارد.
        </p>
      </DialogBody>
      <DialogActions>
        <Button variant="primary" type="button" onClick={() => setShowStreakInfo(false)}>
          متوجه شدم
        </Button>
      </DialogActions>
    </div>
  </Dialog>
);
