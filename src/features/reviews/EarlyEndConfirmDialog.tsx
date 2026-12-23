import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { ConfirmDialog } from '../../shared/components/overlay/ConfirmDialog';

export interface EarlyEndConfirmDialogProps {
  open: boolean;
  cycle: Cycle | null;
  /** Set when a month review closes the season on the month's last day instead of today. */
  monthEnd?: string | null;
  /** Unused months that go back to the pass, as a finished sentence (src/app); null = none. */
  monthsBackFa?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Early end of a cycle (ADR-023 §4). Not reversible in one tap, so it names the exact
 * effect and asks once. Cancel changes nothing. Confirm leads to the cycle-end review.
 * Opened from: cycle settings, weekly «پایان», «بستن فصل» of a month review, and the create-cycle
 * overlap error.
 */
export const EarlyEndConfirmDialog: React.FC<EarlyEndConfirmDialogProps> = ({
  open,
  cycle,
  monthEnd = null,
  monthsBackFa = null,
  onCancel,
  onConfirm,
}) => {
  if (!cycle) return null;
  return (
    <ConfirmDialog
      open={open}
      id="early-end"
      icon={<Flag aria-hidden="true" />}
      title={monthEnd ? <>بستن «{cycle.title}»</> : <>پایان زودهنگام «{cycle.title}»</>}
      confirmLabel={monthEnd ? 'بستن فصل' : 'پایان فصل'}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {monthEnd ? (
        <>
          <p>روز آخر این فصل {formatPersianDate(monthEnd, { short: true })} می‌شود. روزهای بعد از آن در این فصل شمرده نمی‌شوند، ولی ثبتشان پاک نمی‌شود.</p>
          <p>اگر نظرت عوض شد، تا پایان ماه بعد می‌توانی همین فصل را ادامه بدهی.</p>
        </>
      ) : (
        <>
          <p>امروز آخرین روز این فصل حساب می‌شود و با همین ثبت‌ها بسته می‌شود؛ روزهای باقی‌مانده ثبت‌نشده حساب نمی‌شوند. اگر نظرت عوض شد، از «سوابق» می‌توانی به فصل برگردی.</p>
          <p>فصل تازه را همین حالا می‌توانی بسازی؛ از فردا شروع می‌شود، چون هر روز فقط به یک فصل تعلق دارد و امروز جزو همین فصل است.</p>
        </>
      )}
      {monthsBackFa ? <p id="early-end-months-back">{monthsBackFa}</p> : null}
    </ConfirmDialog>
  );
};
