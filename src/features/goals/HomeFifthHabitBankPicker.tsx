import React, { useState } from 'react';
import { Library } from 'lucide-react';
import { HabitBankPicker } from './HabitBankPicker';
import type { HabitBankItem } from '../../../shared/data/habitBank';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import { Dialog } from '../../shared/components/overlay/Dialog';

import { Button } from '../../design-system';
export interface HomeFifthHabitBankPickerProps {
  featureFlags?: FeatureFlags | null;
  onPick: (item: HabitBankItem) => void;
  selectedBankItemId?: string | null;
}

/**
 * Opens Habit Bank (every-day items only) for Home 5th habit naming.
 * Hidden when habitBank flag is off.
 */
export const HomeFifthHabitBankPicker: React.FC<HomeFifthHabitBankPickerProps> = ({
  featureFlags = null,
  onPick,
  selectedBankItemId = null,
}) => {
  const [open, setOpen] = useState(false);
  if (!isFeatureEnabled(featureFlags, 'habitBank')) return null;

  return (
    <>
      <Button variant="ghost"
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-9 px-3 text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap focus-ring-tactical"
      >
        <Library className="w-3.5 h-3.5" />
        انتخاب از بانک عادت‌ها
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="lg"
        titleId="home-fifth-bank-title"
        descriptionId="home-fifth-bank-desc"
      >
        <div className="p-5" dir="rtl">
          <h3 id="home-fifth-bank-title" className="sr-only">
            بانک عادت برای عادت پنجم
          </h3>
          <p id="home-fifth-bank-desc" className="sr-only">
            فقط عادت‌های همه‌روزه
          </p>
          <HabitBankPicker
            context="home_fifth"
            everyDayOnly
            selectedBankItemId={selectedBankItemId}
            onPick={(item) => {
              onPick(item);
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
          />
        </div>
      </Dialog>
    </>
  );
};
