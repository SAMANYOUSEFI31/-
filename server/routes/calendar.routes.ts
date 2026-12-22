/**
 * Evening reminder file (ADR-042 §7). No account, no state, no database: the answer is built
 * from the validated query and server configuration alone.
 */
import type { Express, Request, Response } from 'express';
import { z } from 'zod';
import {
  buildEveningReminderIcs,
  REMINDER_ICS_PATH,
  REMINDER_MAX_SPAN_DAYS,
} from '../../shared/calendar/eveningReminder.js';
import { daysBetween } from '../../shared/utils/dateUtils.js';
import { resolvePublicAppUrl } from '../config/appUrl.js';

const civilDate = z.iso.date();

export const eveningReminderQuerySchema = z
  .object({
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    from: civilDate,
    until: civilDate,
  })
  .strict()
  .refine((q) => q.until >= q.from && Math.abs(daysBetween(q.from, q.until)) <= REMINDER_MAX_SPAN_DAYS);

export function registerCalendarRoutes(app: Express): void {
  app.get(REMINDER_ICS_PATH, (req: Request, res: Response) => {
    // The Vercel rewrite adds `?path=calendar/evening.ics`; it is routing, not input.
    const { path: _path, 'path[]': _pathList, ...query } = req.query;
    const parsed = eveningReminderQuerySchema.safeParse(query);
    if (!parsed.success) {
      return res.status(400).json({ code: 'VALIDATION_ERROR', messageFa: 'نشانی یادآور نامعتبر است.' });
    }
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="bushido.ics"');
    res.send(
      buildEveningReminderIcs({ ...parsed.data, appUrl: resolvePublicAppUrl(), now: new Date() })
    );
  });
}
