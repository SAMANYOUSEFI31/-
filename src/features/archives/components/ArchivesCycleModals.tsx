import React from 'react';
import { ConfirmDialog } from '../../../shared/components/overlay/ConfirmDialog';
import { Trash2, Undo2 } from 'lucide-react';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';

export interface ArchivesCycleModalsProps {
  [key: string]: any;
}

export const ArchivesCycleModals: React.FC<ArchivesCycleModalsProps> = (props) => {
  const {
    currentCycle,
    restoredEndDate,
    handleConfirmDelete,
    handleConfirmReturn,
    setShowDeleteConfirmModal,
    setShowReturnConfirmModal,
    showDeleteConfirmModal,
    showReturnConfirmModal
  } = props;

  return (
    <>
      <ConfirmDialog
        open={Boolean(showReturnConfirmModal)}
        id="archives-return"
        icon={<Undo2 aria-hidden="true" />}
        title="بازگشت به فصل"
        confirmLabel="بازگشت به فصل"
        onConfirm={handleConfirmReturn}
        onCancel={() => setShowReturnConfirmModal(false)}
      >
        <p>
          فصل <strong className="text-role-primary">«{currentCycle?.title}»</strong> ادامه پیدا می‌کند
          {restoredEndDate ? <> و پایانش به {formatPersianDate(restoredEndDate, { short: true })} برمی‌گردد</> : null}.
          روزهایی که از پایان زودهنگام تا امروز ثبت نکرده‌ای، ثبت‌نشده حساب می‌شوند و مرور پایان فصل دوباره در آخر دوره می‌آید.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(showDeleteConfirmModal)}
        id="archives-delete"
        tone="danger"
        icon={<Trash2 aria-hidden="true" />}
        title="حذف دائمی فصل"
        confirmLabel="حذف فصل"
        confirmIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
        onConfirm={handleConfirmDelete}
        onCancel={() => setShowDeleteConfirmModal(false)}
      >
        <p>
          فصل <strong className="text-role-primary">«{currentCycle?.title}»</strong> همراه با روزهای ثبت‌شده، کالبدشکافی‌ها و مرورهای این فصل برای همیشه حذف می‌شود.
        </p>
        <p className="font-bold text-role-primary">راه بازگرداندن نیست.</p>
      </ConfirmDialog>
    </>
  );
};
