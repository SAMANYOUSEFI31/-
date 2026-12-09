import React from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../../utils/audioEffects';
import { Layers, Archive, ArchiveRestore, Trash2, AlertTriangle, Unlock } from 'lucide-react';
import { CustomHabitFields } from '../../habits/CustomHabitFields';
import { BUSHIDO_CRIMSON_THEME } from '../../../shared/utils/themeUtils';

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

  return (
    <>
      {/* New Cycle Creation Modal */}
      {showNewCycleModal && (
        <div className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-z3 border-standard radius-modal w-full max-w-lg p-5 sm:p-6 space-y-4 shadow-subtle animate-in zoom-in-95 duration-150">
            <h3 className="font-bold text-base sm:text-lg text-role-primary flex items-center gap-2">
              <Layers className="w-5 h-5 text-role-secondary" />
              <span>تعریف چرخه ۹۰ روزه جدید</span>
            </h3>

            {modalOverlapError && (
              <div className="bg-debt-subtle border border-debt-subtle text-debt radius-component p-3 text-xs font-medium flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-debt shrink-0 mt-0.5" />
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
                  className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                />
              </div>

              <div>
                <label className="text-xs text-role-secondary block mb-1">تاریخ شروع (YYYY-MM-DD):</label>
                <input
                  type="date"
                  value={newStartDate}
                  onChange={e => setNewStartDate(e.target.value)}
                  required
                  className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary font-mono focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                />
              </div>

              <div>
                <label className="text-xs text-role-secondary block mb-1">هدف اصلی چرخه:</label>
                <textarea
                  value={newTheme}
                  onChange={e => setNewTheme(e.target.value)}
                  rows={2}
                  className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition resize-none"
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
                  className="btn-contract-secondary px-4 py-2 radius-component text-xs font-bold"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="btn-contract-primary font-bold px-5 py-2 radius-component text-xs shadow-subtle"
                >
                  ایجاد و شروع چرخه
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Cycle Confirmation Modal */}
      {showArchiveConfirmModal && (
        <div className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-z3 border-standard radius-modal w-full max-w-md p-5 sm:p-6 space-y-4 shadow-subtle animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
                <Archive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base text-role-primary">
                  تأیید بایگانی نهایی چرخه
                </h3>
                <p className="text-xs text-role-muted mt-0.5">
                  قفل سوابق تاریخی در بایگانی بوشیدو
                </p>
              </div>
            </div>

            <p className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5">
              آیا از انتقال چرخه <strong className="text-amber">«{currentCycle.title}»</strong> به بایگانی رسمی اطمینان دارید؟
            </p>

            <div className="flex items-center justify-start gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowArchiveConfirmModal(false)}
                className="btn-contract-secondary px-3.5 py-2 radius-component text-xs font-bold"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmArchive}
                className="btn-contract-primary font-bold px-4 py-2 radius-component text-xs flex items-center gap-1.5 shadow-subtle"
              >
                <Archive className="w-3.5 h-3.5 text-role-muted" />
                <span>تأیید بایگانی</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unarchive Cycle Confirmation Modal */}
      {showUnarchiveConfirmModal && (
        <div className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-z3 border-standard radius-modal w-full max-w-md p-5 sm:p-6 space-y-4 shadow-subtle animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
                <Unlock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base text-role-primary">
                  خروج چرخه از بایگانی
                </h3>
                <p className="text-xs text-role-muted mt-0.5">
                  بازگرداندن به حالت فعال
                </p>
              </div>
            </div>

            <p className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5">
              آیا مایلید چرخه <strong className="text-amber">«{currentCycle.title}»</strong> را از حالت بایگانی خارج کنید تا بتوانید مجدداً روزها را ثبت یا ویرایش نمایید؟
            </p>

            <div className="flex items-center justify-start gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUnarchiveConfirmModal(false)}
                className="btn-contract-secondary px-3.5 py-2 radius-component text-xs font-bold"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmUnarchive}
                className="btn-contract-primary font-bold px-4 py-2 radius-component text-xs flex items-center gap-1.5 shadow-subtle"
              >
                <Unlock className="w-3.5 h-3.5 text-role-muted" />
                <span>تأیید خروج</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Cycle Confirmation Modal */}
      {showDeleteConfirmModal && (
        <div className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-z3 border border-debt-subtle radius-modal w-full max-w-md p-5 sm:p-6 space-y-4 shadow-subtle animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 radius-card bg-debt-subtle border border-debt-subtle flex items-center justify-center text-debt shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm sm:text-base text-role-primary">
                  تأیید حذف دائمی چرخه
                </h3>
                <p className="text-xs text-debt mt-0.5">
                  غیرقابل بازگشت
                </p>
              </div>
            </div>

            <p className="text-xs text-role-secondary leading-relaxed surface-z0 border-standard radius-card p-3.5">
              آیا از حذف کامل <strong className="text-amber">«{currentCycle.title}»</strong> و تمام لاگ‌ها و سوابق آن اطمینان دارید؟
            </p>

            <div className="flex items-center justify-start gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirmModal(false)}
                className="btn-contract-secondary px-3.5 py-2 radius-component text-xs font-bold"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="btn-contract-danger font-bold px-4 py-2 radius-component text-xs flex items-center gap-1.5 shadow-subtle focus-ring-tactical"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف قطعی</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
};
