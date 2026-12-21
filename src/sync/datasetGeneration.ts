import { safeGetLocalStorage, safeSetLocalStorage, normalizeUserId } from './storageCore';

const PREFIX = 'bushido_dataset_generation_';

export function datasetGenerationKey(userId?: string | null): string {
  const id = normalizeUserId(userId);
  return `${PREFIX}${id || 'guest'}`;
}

export function readDatasetGeneration(userId?: string | null): number {
  const raw = safeGetLocalStorage(datasetGenerationKey(userId));
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function writeDatasetGeneration(userId: string | null | undefined, generation: number): void {
  if (!Number.isInteger(generation) || generation < 1) return;
  safeSetLocalStorage(datasetGenerationKey(userId), String(generation));
}

export function applyStaleDatasetGeneration(
  userId: string | null | undefined,
  body: { code?: string; datasetGeneration?: number } | null | undefined
): void {
  if (body?.code === 'DATASET_GENERATION_STALE' && typeof body.datasetGeneration === 'number') {
    writeDatasetGeneration(userId, body.datasetGeneration);
  }
}

export function datasetGenerationHeaders(
  userId: string | null | undefined,
  headers: Record<string, string> = {}
): Record<string, string> {
  return {
    ...headers,
    'X-Dataset-Generation': String(readDatasetGeneration(userId)),
  };
}
