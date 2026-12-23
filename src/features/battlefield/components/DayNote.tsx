import React from 'react';
import { NotebookPen, Plus } from 'lucide-react';
import { TextArea } from '../../../design-system';
import { Disclosure } from '../../../shared/components/layout/Disclosure';
import { NoteConflictChoice } from '../NoteConflictChoice';
import type { DayNoteModel } from '../useDayNote';

/** PRD 2.1: the day note folds into one row until it has text; drafts survive in formDrafts. */
export function DayNote({ note, isLocked, isFuture, isSample, isPendingSync }: {
  note: DayNoteModel;
  isLocked: boolean;
  isFuture: boolean;
  isSample: boolean;
  /** The day's row is still only on this device. */
  isPendingSync: boolean;
}) {
  const { notesValue, isNoteOpen, isSaved, noteConflict, tickTrace, textareaRef } = note;
  return (
    <Disclosure
      id="battlefield-daily-notes-toggle"
      panelId="battlefield-daily-notes-section"
      open={isNoteOpen}
      onOpenChange={note.setNoteOpenChoice}
      summary={
        <span className="inline-flex items-center gap-2">
          {notesValue ? <NotebookPen aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
          یادداشت روز
        </span>
      }
    >
      <div className="flex flex-col gap-2">
      {tickTrace ? (
        <p className="text-xs text-role-secondary leading-relaxed text-start">
          آخرین تغییر تو روی این روز نگه داشته شد؛ وضعیت فعلی از سرور آمده است.
        </p>
      ) : null}
      {noteConflict ? (
        <NoteConflictChoice
          conflict={noteConflict}
          onKeepLocal={note.keepLocalNote}
          onKeepServer={note.keepServerNote}
        />
      ) : null}
      <TextArea
        id="battlefield-daily-notes"
        data-draft-kept=""
        aria-label="یادداشت روز"
        ref={textareaRef}
        value={notesValue}
        onChange={(e) => { if (!isLocked) note.changeNote(e.target.value); }}
        onBlur={() => { if (!isLocked) note.flushPendingNotes(); }}
        disabled={isLocked}
        placeholder={isLocked ? '' : 'چه چیزی از امروز یادت بماند؟'}
        rows={3}
        className="overflow-hidden"
      />
      <p id="battlefield-notes-status-badge" role="status" className="text-xs text-role-muted leading-relaxed text-start">
        {isFuture
          ? 'در خود روز باز می‌شود.'
          : isSample
            ? 'نمونه (فقط‌خواندنی)'
            : !isSaved
              ? 'در حال ذخیره…'
              : notesValue
                ? (isPendingSync
                  ? 'روی این دستگاه ذخیره شد'
                  : 'همگام شد')
                : 'اختیاری'}
      </p>
      </div>
    </Disclosure>
  );
}
