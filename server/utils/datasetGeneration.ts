import type { Response } from 'express';
import { findUserById } from '../db/index.js';
import type { AuthenticatedRequest } from '../auth.js';

export const DATASET_GENERATION_HEADER = 'x-dataset-generation';

export function readRequestedDatasetGeneration(req: AuthenticatedRequest): number {
  const raw = req.headers[DATASET_GENERATION_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || value === '') return 1;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * After a reset, datasetGeneration increments. A queued CREATE_* from another
 * device still carries the previous generation and must not revive deleted rows.
 * Missing header is treated as generation 1 so existing tests keep working until
 * the first reset.
 */
export async function rejectStaleDatasetGeneration(
  req: AuthenticatedRequest,
  res: Response
): Promise<boolean> {
  const userId = req.user?.userId;
  if (!userId) return false;
  const user = await findUserById(userId);
  const current = user?.datasetGeneration ?? 1;
  const requested = readRequestedDatasetGeneration(req);
  if (requested === current) return false;
  res.status(409).json({
    code: 'DATASET_GENERATION_STALE',
    messageFa: 'داده‌های این حساب بازنشانی شده؛ این ساخت دیگر پذیرفته نمی‌شود.',
    datasetGeneration: current,
  });
  return true;
}
