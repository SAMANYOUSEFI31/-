import React, { useRef } from 'react';
import { Dialog } from '../../../shared/components/overlay/Dialog';
import { Layers, Archive, Trash2, AlertTriangle, Unlock } from 'lucide-react';
import { CustomHabitFields } from '../../habits/CustomHabitFields';

export interface ArchivesCycleModalsProps {
  [key: string]: any;
}

export const ArchivesCycleModals: React.FC<ArchivesCycleModalsProps> = (props) => {
  const {
    currentCycle,
    handleConfirmArchive,
    handleConfirmDelete,
    handleConfirmUnarchive,
    handleCreateCycleSubmit,
    modalOverlapError,
    newCustomHabitSubtitle,
    newCustomHabitTitle,
    newStartDate,
    newTheme,
    newTitle,
    setNewCustomHabitSubtitle,
    setNewCustomHabitTitle,
    setNewStartDate,
    setNewTheme,
    setNewTitle,
    setShowArchiveConfirmModal,
    setShowDeleteConfirmModal,
    setShowNewCycleModal,
    setShowUnarchiveConfirmModal,
    showArchiveConfirmModal,
    showDeleteConfirmModal,
    showNewCycleModal,
    showUnarchiveConfirmModal
  } = props;

  const deleteCancelRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Dialog
        open={showNewCycleModal}
        onClose={() => setShowNewCycleModal(false)}
        size="lg"
        titleId="archives-new-cycle-title"
        panelClassName="p-5 sm:p-6 space-y-4 overflow-hidden"
      >
        <h3 id="archives-new-cycle-title" className="font-bold text-base sm:text-lg text-role-primary flex items-center gap-2">
          <Layers className="w-5 h-5 text-role-secondary" />
          <span>تعریف چرخه جدید</span>
        </h3>

        {modalOverlapError && (
          <div className="bg-alert-subtle border border-alert-subtle text-alert radius-component p-3 text-xs font-medium flex items-start gap-2.5" role="alert">
            <AlertTriangle className="w-4 h-4 text-alert shrink-0 mt-0.5" />
            <span className="leading-relaxed">{modalOverlapError}</span>
          </div>
        )}

        <form onSubmit={handleCreateCycleSubmit} className="space-y-3.5">
          <div>
            <label className="text-xs text-role-secondary block mb-1">عنوان چرخه:</label>
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              required
              className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors"
            />
          </div>

          <div>
            <label className="text-xs text-role-secondary block mb-1">تاریخ شروع (YYYY-MM-DD):</label>
            <input
              type="date"
              value={newStartDate}
              onChange={e => setNewStartDate(e.target.value)}
              required
              className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary font-mono focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors"
            />
          </div>

          <div>
            <label className="text-xs text-role-secondary block mb-1">معنا یا چرایی چرخه:</label>
            <textarea
              value={newTheme}
              onChange={e => setNewTheme(e.target.value)}
              rows={2}
              className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors resize-none leading-relaxed"
            />
          </div>

          <div className="surface-z2 border-standard radius-card p-3">
            <CustomHabitFields
              idPrefix="archives-habit"
              title={newCustomHabitTitle}
              subtitle={newCustomHabitSubtitle}
              onTitleChange={setNewCustomHabitTitle}
              onSubtitleChange={setNewCustomHabitSubtitle}
            />
          </div>

          <div className="flex items-center justify-start gap-2 pt-3 border-t border-standard">
            <button
              type="button"
              onClick={() => setShowNewCycleModal(false)}
              className="btn-contract-secondary px-4 py-2 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="btn-contract-primary font-bold px-5 py-2 min-h-[44px] radius-component text-xs shadow-subtle focus-ring-tactical"
            >
              ایجاد و شروع چرخه
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={showArchiveConfirmModal}
        onClose={() => setShowArchiveConfirmModal(false)}
        size="md"
        titleId="archives-archive-title"
        descriptionId="archives-archive-desc"
        panelClassName="p-5 sm:p-6 space-y-4 overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h3 id="archives-archive-title" className="font-bold text-sm sm:text-base text-role-primary">
              بایگانی چرخه
            </h3>
            <p className="text-xs text-role-muted mt-0.5">
              سوابق در دیوان می‌مانند؛ ثبت روز جدید بسته می‌شود
            </p>
          </div>
        </div>

        <p id="archives-archive-desc" className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5">
          چرخه <strong className="text-role-primary">«{currentCycle?.title}»</strong> به بایگانی منتقل می‌شود.
        </p>

        <div className="flex items-center justify-start gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowArchiveConfirmModal(false)}
            className="btn-contract-secondary px-3.5 py-2 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleConfirmArchive}
            className="btn-contract-primary font-bold px-4 py-2 min-h-[44px] radius-component text-xs flex items-center gap-1.5 shadow-subtle focus-ring-tactical"
          >
            <Archive className="w-3.5 h-3.5 text-role-muted" />
            <span>تأیید بایگانی</span>
          </button>
        </div>
      </Dialog>

      <Dialog
        open={showUnarchiveConfirmModal}
        onClose={() => setShowUnarchiveConfirmModal(false)}
        size="md"
        titleId="archives-unarchive-title"
        descriptionId="archives-unarchive-desc"
        panelClassName="p-5 sm:p-6 space-y-4 overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
            <Unlock className="w-5 h-5" />
          </div>
          <div>
            <h3 id="archives-unarchive-title" className="font-bold text-sm sm:text-base text-role-primary">
              خروج از بایگانی
            </h3>
            <p className="text-xs text-role-muted mt-0.5">
              بازگشت به حالت فعال
            </p>
          </div>
        </div>

        <p id="archives-unarchive-desc" className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5">
          چرخه <strong className="text-role-primary">«{currentCycle?.title}»</strong> دوباره برای ثبت و ویرایش روز باز می‌شود.
        </p>

        <div className="flex items-center justify-start gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowUnarchiveConfirmModal(false)}
            className="btn-contract-secondary px-3.5 py-2 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleConfirmUnarchive}
            className="btn-contract-primary font-bold px-4 py-2 min-h-[44px] radius-component text-xs flex items-center gap-1.5 shadow-subtle focus-ring-tactical"
          >
            <Unlock className="w-3.5 h-3.5 text-role-muted" />
            <span>تأیید خروج</span>
          </button>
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
        panelClassName="p-5 sm:p-6 space-y-4 border border-alert-subtle overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 radius-card bg-alert-subtle border border-alert-subtle flex items-center justify-center text-alert shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 id="archives-delete-title" className="font-bold text-sm sm:text-base text-role-primary">
              حذف دائمی چرخه
            </h3>
            <p className="text-xs text-alert mt-0.5">
              غیرقابل بازگشت
            </p>
          </div>
        </div>

        <p id="archives-delete-desc" className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5">
          چرخه <strong className="text-role-primary">«{currentCycle?.title}»</strong> و تمام لاگ‌هایش برای همیشه حذف می‌شوند.
        </p>

        <div className="flex items-center justify-start gap-2 pt-2">
          <button
            ref={deleteCancelRef}
            type="button"
            onClick={() => setShowDeleteConfirmModal(false)}
            className="btn-contract-secondary px-3.5 py-2 min-h-[44px] radius-component text-xs font-bold focus-ring-tactical"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            className="btn-contract-danger font-bold px-4 py-2 min-h-[44px] radius-component text-xs flex items-center gap-1.5 shadow-subtle focus-ring-tactical"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف قطعی</span>
          </button>
        </div>
      </Dialog>
    </>
  );
};
