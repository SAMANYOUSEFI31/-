import React, { useRef } from 'react';
import { Dialog } from '../../../shared/components/overlay/Dialog';
import { Trash2, Unlock } from 'lucide-react';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';

import { Button } from '../../../design-system';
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

  const deleteCancelRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Dialog
        open={showUnarchiveConfirmModal}
        onClose={() => setShowUnarchiveConfirmModal(false)}
        size="md"
        titleId="archives-unarchive-title"
        descriptionId="archives-unarchive-desc"
        panelClassName="p-5 sm:p-6 space-y-4 overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 radius-container surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
            <Unlock className="w-5 h-5" />
          </div>
          <div>
            <h3 id="archives-unarchive-title" className="font-bold text-base text-role-primary">
              خروج از بایگانی
            </h3>
            <p className="text-xs text-role-muted mt-0.5">
              بازگشت به حالت فعال
            </p>
          </div>
        </div>

        <p id="archives-unarchive-desc" className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-container p-4">
          چرخه <strong className="text-role-primary">«{currentCycle?.title}»</strong> دوباره برای ثبت و ویرایش روز باز می‌شود.
          {currentCycle?.endedEarlyAt && restoredEndDate ? (
            <> تاریخ پایان به {formatPersianDate(restoredEndDate, { short: true })} برمی‌گردد.</>
          ) : null}
        </p>

        <div className="flex items-center justify-start gap-2 pt-2">
          <Button variant="secondary"
            type="button"
            onClick={() => setShowUnarchiveConfirmModal(false)}
            className="px-4 py-2 min-h-11 radius-control text-xs font-bold focus-ring-tactical"
          >
            انصراف
          </Button>
          <Button variant="primary"
            type="button"
            onClick={handleConfirmUnarchive}
            className="font-bold px-4 py-2 min-h-11 radius-control text-xs flex items-center gap-2 shadow-raised focus-ring-tactical"
          >
            <Unlock className="w-3.5 h-3.5 text-role-muted" />
            <span>تأیید خروج</span>
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={showDeleteConfirmModal}
        onClose={() => setShowDeleteConfirmModal(false)}
        alert
        size="md"
        titleId="archives-delete-title"
        descriptionId="archives-delete-desc"
        initialFocusRef={deleteCancelRef}
        autoFocusFirst={false}
        panelClassName="p-5 sm:p-6 space-y-4 border border-danger-subtle overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 radius-container bg-danger-subtle border border-danger-subtle flex items-center justify-center text-danger shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 id="archives-delete-title" className="font-bold text-base text-role-primary">
              حذف دائمی چرخه
            </h3>
            <p className="text-xs text-danger mt-0.5">
              غیرقابل بازگشت
            </p>
          </div>
        </div>

        <p id="archives-delete-desc" className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-container p-4">
          چرخه <strong className="text-role-primary">«{currentCycle?.title}»</strong> همراه با روزهای ثبت‌شده، کالبدشکافی‌ها و مرورهای این چرخه برای همیشه حذف می‌شود.
        </p>

        <div className="flex items-center justify-start gap-2 pt-2">
          <Button variant="secondary"
            ref={deleteCancelRef}
            type="button"
            onClick={() => setShowDeleteConfirmModal(false)}
            className="px-4 py-2 min-h-11 radius-control text-xs font-bold focus-ring-tactical"
          >
            انصراف
          </Button>
          <Button variant="danger"
            type="button"
            onClick={handleConfirmDelete}
            className="font-bold px-4 py-2 min-h-11 radius-control text-xs flex items-center gap-2 shadow-raised focus-ring-tactical"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف قطعی</span>
          </Button>
        </div>
      </Dialog>
    </>
  );
};
