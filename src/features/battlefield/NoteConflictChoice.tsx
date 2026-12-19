import React from 'react';
import { Button } from '../../design-system';
import type { NoteConflictChoice as NoteConflict } from '../../sync/conflictIntent';

export function NoteConflictChoice({
  conflict,
  onKeepLocal,
  onKeepServer,
}: {
  conflict: NoteConflict;
  onKeepLocal: () => void;
  onKeepServer: () => void;
}) {
  return (
    <div className="surface-z2 border-standard radius-container p-4 space-y-3">
      <p className="text-xs text-role-secondary leading-relaxed text-start">
        این یادداشت روی دستگاه دیگری هم عوض شده. متن تو پاک نشده؛ یکی را انتخاب کن.
      </p>
      <div className="space-y-2">
        <p className="text-xs font-bold text-role-primary">متن تو</p>
        <p className="text-xs text-role-secondary leading-relaxed text-start whitespace-pre-wrap">{conflict.localText || '—'}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-role-primary">متن سرور</p>
        <p className="text-xs text-role-secondary leading-relaxed text-start whitespace-pre-wrap">{conflict.serverText || '—'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" type="button" onClick={onKeepLocal} className="whitespace-nowrap min-h-11">
          نگه داشتن متن من
        </Button>
        <Button variant="ghost" type="button" onClick={onKeepServer} className="whitespace-nowrap min-h-11">
          استفاده از متن سرور
        </Button>
      </div>
    </div>
  );
}
