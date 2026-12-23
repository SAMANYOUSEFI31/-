import crypto from 'node:crypto';
import type { Request } from 'express';

/**
 * Vercel sends `Authorization: Bearer $CRON_SECRET` with a scheduled request. Without a secret of
 * at least 16 characters every request is refused, so the scheduled job is simply off.
 */
export function isCronRequest(req: Request, env: NodeJS.ProcessEnv = process.env): boolean {
  const secret = env.CRON_SECRET?.trim() ?? '';
  if (secret.length < 16) return false;
  const digest = (value: string) => crypto.createHash('sha256').update(value).digest();
  return crypto.timingSafeEqual(digest(req.headers.authorization ?? ''), digest(`Bearer ${secret}`));
}
