import { safeGetLocalStorage, safeRemoveLocalStorage, safeSetLocalStorage, normalizeUserId } from '../../sync/storageCore';

const PREFIX = 'bushido_draft:';

export function namespacedDraftKey(
  userId: string | null | undefined,
  entityId: string
): string {
  return `${PREFIX}${normalizeUserId(userId) || 'guest'}:${entityId}`;
}

export function writeNamespacedDraft(
  userId: string | null | undefined,
  entityId: string,
  value: string
): void {
  const key = namespacedDraftKey(userId, entityId);
  if (!value) {
    safeRemoveLocalStorage(key);
    return;
  }
  safeSetLocalStorage(key, value);
}

export function readNamespacedDraft(
  userId: string | null | undefined,
  entityId: string
): string | null {
  return safeGetLocalStorage(namespacedDraftKey(userId, entityId));
}

const dirtyForms = new Set<string>();
let exportInProgress = false;

export function markFormDirty(formId: string, dirty: boolean): void {
  if (dirty) dirtyForms.add(formId);
  else dirtyForms.delete(formId);
}

export function hasDirtyForm(): boolean {
  return dirtyForms.size > 0;
}

export function setExportInProgress(active: boolean): void {
  exportInProgress = active;
}

export function isExportInProgress(): boolean {
  return exportInProgress;
}

export function resetUpdateSafetyRuntimeForTests(): void {
  dirtyForms.clear();
  exportInProgress = false;
}
