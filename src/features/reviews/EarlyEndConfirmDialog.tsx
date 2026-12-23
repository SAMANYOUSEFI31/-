import React from 'react';
import { Flag } from 'lucide-react';
import type { Cycle } from '../../../shared/types';
import { ConfirmDialog } from '../../shared/components/overlay/ConfirmDialog';

export interface EarlyEndConfirmDialogProps {
  open: boolean;
  cycle: Cycle | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Early end of a cycle (ADR-023 §4). Not reversible in one tap, so it names the exact
 * effect and asks once. Cancel changes nothing. Confirm leads to the cycle-end review.
 * Opened from: cycle settings, weekly «پایان», and the create-cycle overlap error.
 */
export const EarlyEndConfirmDialog: React.FC<EarlyEndConfirmDialogProps> = ({ open, cycle, onCancel, onConfirm }) => {
  if (!cycle) return null;
  return (
    <ConfirmDialog
      open={open}
      id="early-end"
      icon={<Flag aria-hidden="true" />}
      title={<>پایان زودهنگام «{cycle.title}»</>}
      confirmLabel="پایان فصل"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>امروز آخرین روز این فصل حساب می‌شود و با همین ثبت‌ها بسته می‌شود؛ روزهای باقی‌مانده ثبت‌نشده حساب نمی‌شوند. اگر نظرت عوض شد، از «سوابق» می‌توانی به فصل برگردی.</p>
      <p>فصل تازه را همین حالا می‌توانی بسازی؛ از فردا شروع می‌شود، چون هر روز فقط به یک فصل تعلق دارد و امروز جزو همین فصل است.</p>
    </ConfirmDialog>
  );
};
