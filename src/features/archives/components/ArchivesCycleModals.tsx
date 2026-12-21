import React from 'react';
import { ConfirmDialog } from '../../../shared/components/overlay/ConfirmDialog';
import { Trash2, Unlock } from 'lucide-react';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';

export interface ArchivesCycleModalsProps {
  [key: string]: any;
}

export const ArchivesCycleModals: React.FC<ArchivesCycleModalsProps> = (props) => {
  const {
    currentCycle,
    restoredEndDate,
    handleConfirmDelete,
    handleConfirmUnarchive,
    setShowDeleteConfirmModal,
    setShowUnarchiveConfirmModal,
    showDeleteConfirmModal,
    showUnarchiveConfirmModal
  } = props;

  return (
    <>
      <ConfirmDialog
        open={Boolean(showUnarchiveConfirmModal)}
        id="archives-unarchive"
        icon={<Unlock aria-hidden="true" />}
        title="خروج از بایگانی"
        confirmLabel="خروج از بایگانی"
        onConfirm={handleConfirmUnarchive}
        onCancel={() => setShowUnarchiveConfirmModal(false)}
      >
        <p>
          فصل <strong className="text-role-primary">«{currentCycle?.title}»</strong> دوباره برای ثبت و ویرایش روز باز می‌شود.
          {currentCycle?.endedEarlyAt && restoredEndDate ? (
            <> تاریخ پایان به {formatPersianDate(restoredEndDate, { short: true })} برمی‌گردد.</>
          ) : null}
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
