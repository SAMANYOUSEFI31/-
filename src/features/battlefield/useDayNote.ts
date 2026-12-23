import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Cycle, DailyLog } from '../../../shared/types';
import { isDateBeforeCycleStart } from '../../../shared/engine/cycleDayRange';
import { createVirtualIncompletePlaceholder } from '../../../shared/engine/incompleteAutopsy';
import {
  clearNoteConflict,
  readNoteConflict,
  readTickChangeTrace,
} from '../../sync/conflictIntent';
import {
  markFormDirty,
  readNamespacedDraft,
  writeNamespacedDraft,
} from '../../shared/pwa/formDrafts';

/**
 * The day note: typing, draft, debounced save, flush on day change or unmount, and the choice
 * after a conflict. `latestActiveLogRef` is the view's newest row of the day, shared with the
 * pillar tiles so a note save never writes back an older tick (and the other way round).
 */
export function useDayNote(options: {
  selectedDate: string;
  activeLog: DailyLog;
  logs: DailyLog[];
  currentCycle: Cycle | null;
  ownerId: string | null;
  logicalToday: string;
  isSample: boolean;
  latestActiveLogRef: MutableRefObject<DailyLog>;
  /** The day changed: the view drops its optimistic row. */
  onDayChanged: () => void;
  onUpdateLog: (log: DailyLog) => void;
}) {
  const {
    selectedDate, activeLog, logs, currentCycle, ownerId, logicalToday,
    isSample: isDemoCyclePreview, latestActiveLogRef, onDayChanged, onUpdateLog,
  } = options;
  const isFuture = selectedDate > logicalToday;
  // Local state for smooth, real-time typing in notes without UI stutter
  const [notesValue, setNotesValue] = useState(activeLog?.notes || '');
  // PRD 2.1: the note row is open when it has text or a conflict, unless the user closed or opened it
  // by hand (typing counts as open); derived, so a transient boot value never leaves an empty note open.
  const [noteOpenChoice, setNoteOpenChoice] = useState<boolean | null>(null);
  const [isSaved, setIsSaved] = useState(true);
  const [noteConflict, setNoteConflict] = useState(() =>
    readNoteConflict(ownerId, 'daily-notes', selectedDate)
  );
  const tickTrace = readTickChangeTrace(ownerId, selectedDate);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Keep latest notes, activeLog, and handler in refs to guarantee zero data-loss on rapid unmount / date switch / rapid habit taps
  const latestNotesRef = useRef(notesValue);
  latestNotesRef.current = notesValue;

  const onUpdateLogRef = useRef(onUpdateLog);
  onUpdateLogRef.current = onUpdateLog;
  const ownerIdRef = useRef(ownerId);
  ownerIdRef.current = ownerId;

  // Date the in-memory notes belong to. Declared before flush so a day change
  // writes the pending text onto that day, not the destination day.
  const lastSyncDateRef = useRef(selectedDate);
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const currentCycleRef = useRef(currentCycle);
  currentCycleRef.current = currentCycle;
  const logicalTodayRef = useRef(logicalToday);
  logicalTodayRef.current = logicalToday;
  const isDemoCyclePreviewRef = useRef(isDemoCyclePreview);
  isDemoCyclePreviewRef.current = isDemoCyclePreview;

  // The note of `date` is decided: its draft and its «unsaved» flag go together, whichever way it was
  // saved. A flag left behind would hold every app update until the session ends, and a draft left
  // behind would come back over a newer text from another device.
  const settleNote = useCallback((date: string) => {
    markFormDirty(`battlefield-notes:${date}`, false);
    writeNamespacedDraft(ownerIdRef.current, `daily-notes:${date}`, '');
  }, []);
  const saveNote = useCallback((updated: DailyLog) => {
    latestActiveLogRef.current = updated;
    onUpdateLogRef.current(updated);
    settleNote(updated.date);
  }, [settleNote]);

  // Flush any pending note changes immediately onto the day they were typed.
  const flushPendingNotes = useCallback(() => {
    const notesDate = lastSyncDateRef.current;
    const cycle = currentCycleRef.current;
    if (!notesDate || !cycle || isDemoCyclePreviewRef.current) return;
    if (notesDate > logicalTodayRef.current) return;
    // Days after the cycle's end stay writable (between seasons, plan ت۷; ADR-046 §4).
    if (isDateBeforeCycleStart(cycle, notesDate)) return;

    const found = logsRef.current.find(l => l.date === notesDate);
    const currentActiveLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === notesDate)
      ? latestActiveLogRef.current
      : found ?? createVirtualIncompletePlaceholder(cycle.id, notesDate);
    const currentVal = latestNotesRef.current;
    if (currentVal !== (currentActiveLog.notes || '')) {
      const updated: DailyLog = {
        ...currentActiveLog,
        notes: currentVal
      };
      saveNote(updated);
      setIsSaved(true);
    }
  }, [saveNote]);
  useEffect(() => {
    if (lastSyncDateRef.current !== selectedDate) {
      flushPendingNotes();
      setNotesValue(activeLog?.notes || '');
      setIsSaved(true);
      lastSyncDateRef.current = selectedDate;
      latestActiveLogRef.current = activeLog;
      onDayChanged();
    } else if (isSaved && notesValue !== (activeLog?.notes || '')) {
      const pendingConflict = readNoteConflict(ownerId, 'daily-notes', selectedDate);
      if (pendingConflict) {
        setNoteConflict(pendingConflict);
        setNotesValue(pendingConflict.localText);
      } else {
        const draft = readNamespacedDraft(ownerId, `daily-notes:${selectedDate}`);
        if (draft && draft !== (activeLog?.notes || '')) {
          setNotesValue(draft);
          setIsSaved(false);
        } else {
          setNotesValue(activeLog?.notes || '');
        }
      }
    }
    setNoteConflict(readNoteConflict(ownerId, 'daily-notes', selectedDate));
  }, [selectedDate, activeLog?.notes, isSaved, flushPendingNotes, activeLog, ownerId]);

  useEffect(() => {
    setNoteOpenChoice(null);
  }, [selectedDate, ownerId]);
  const isNoteOpen = Boolean(noteConflict) || (noteOpenChoice ?? Boolean(notesValue));

  // Auto-resize textarea height to fit content naturally without awkward drag scroll
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.max(80, textareaRef.current.scrollHeight)}px`;
    }
  }, [notesValue]);

  // Ensure any unsaved pending notes are always flushed on unmount
  useEffect(() => {
    return () => {
      flushPendingNotes();
    };
  }, [flushPendingNotes]);

  // Debounced auto-save to global store
  useEffect(() => {
    if (isFuture || isSaved || noteConflict) return;

    const timer = setTimeout(() => {
      const currentActiveLog = (latestActiveLogRef.current && latestActiveLogRef.current.date === selectedDate)
        ? latestActiveLogRef.current
        : activeLog;
      if (currentActiveLog) {
        const updated: DailyLog = {
          ...currentActiveLog,
          notes: notesValue
        };
        saveNote(updated);
        setIsSaved(true);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [notesValue, isSaved, isFuture, selectedDate, activeLog, noteConflict, ownerId]);

  const changeNote = (val: string) => {
    setNoteOpenChoice(true);
    setNotesValue(val);
    const changed = val !== (activeLog?.notes || '');
    writeNamespacedDraft(ownerId, `daily-notes:${selectedDate}`, changed ? val : '');
    markFormDirty(`battlefield-notes:${selectedDate}`, changed);
    if (isSaved) {
      setIsSaved(false);
    }
  };

  const keepLocalNote = () => {
    if (!noteConflict) return;
    const currentActiveLog = latestActiveLogRef.current || activeLog;
    if (currentActiveLog) {
      const updated = { ...currentActiveLog, notes: noteConflict.localText };
      setNotesValue(noteConflict.localText);
      saveNote(updated);
    }
    clearNoteConflict(ownerId, 'daily-notes', selectedDate);
    setNoteConflict(null);
  };

  const keepServerNote = () => {
    if (!noteConflict) return;
    setNotesValue(noteConflict.serverText);
    clearNoteConflict(ownerId, 'daily-notes', selectedDate);
    setNoteConflict(null);
    settleNote(selectedDate);
  };

  return {
    notesValue,
    isNoteOpen,
    setNoteOpenChoice,
    isSaved,
    noteConflict,
    tickTrace,
    textareaRef,
    changeNote,
    flushPendingNotes,
    keepLocalNote,
    keepServerNote,
  };
}

export type DayNoteModel = ReturnType<typeof useDayNote>;
