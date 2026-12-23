import React, { useState } from 'react';
import { BellRing } from 'lucide-react';
import { ButtonLink, Card, SectionHeader, SelectField } from '../../../design-system';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import {
  buildGoogleCalendarUrl,
  REMINDER_DEFAULT_TIME,
  REMINDER_ICS_PATH,
} from '../../../../shared/calendar/eveningReminder';
import { trackProductEvent } from '../../../shared/analytics';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

/** The instant of `time` on `date` in the device's zone (Google wants UNTIL in UTC). */
function deviceInstant(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

/**
 * «یادآور شبانه» (ADR-042 §7): the user adds a repeating event to their own calendar.
 * The chosen time lives in this component only; nothing is stored or sent by the app.
 */
export const EveningReminderSection: React.FC<{ range: { from: string; until: string } | null }> = ({ range }) => {
  const [time, setTime] = useState(REMINDER_DEFAULT_TIME);
  const [hour, minute] = time.split(':');

  return (
    <section aria-labelledby="settings-reminder-title" className="space-y-2">
      <SectionHeader id="settings-reminder-title" icon={<BellRing aria-hidden="true" />} title="یادآور شبانه" />
      <Card className="space-y-3">
        <p className="text-sm text-role-secondary leading-relaxed text-start">
          یک یادآور به تقویم گوشی‌ات اضافه کن. بوشیدو چیزی نمی‌فرستد و خبر ندارد که اضافه‌اش کرده‌ای.
        </p>
        {range ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-role-primary">ساعت</span>
              <div className="flex items-center gap-2" dir="ltr">
                <SelectField id="reminder-hour" aria-label="ساعت" value={hour} onChange={(e) => setTime(`${e.target.value}:${minute}`)}>
                  {HOURS.map((h) => (
                    <option key={h} value={h}>{toPersianDigits(h)}</option>
                  ))}
                </SelectField>
                <span aria-hidden="true">:</span>
                <SelectField id="reminder-minute" aria-label="دقیقه" value={minute} onChange={(e) => setTime(`${hour}:${e.target.value}`)}>
                  {MINUTES.map((m) => (
                    <option key={m} value={m}>{toPersianDigits(m)}</option>
                  ))}
                </SelectField>
              </div>
            </div>
            <div className="grid grid-cols-1 @md:grid-cols-2 gap-2">
              {/* A new browsing context: an installed iOS PWA has no way back from an inline file. */}
              <ButtonLink
                id="reminder-ics"
                href={`${REMINDER_ICS_PATH}?${new URLSearchParams({ time, ...range }).toString()}`}
                target="_blank"
                rel="noopener"
                onClick={() => trackProductEvent({ name: 'app_calendar_reminder_opened', props: { target: 'ics' } })}
              >
                افزودن به تقویم گوشی
              </ButtonLink>
              <ButtonLink
                id="reminder-google"
                href={buildGoogleCalendarUrl({
                  time,
                  ...range,
                  appUrl: window.location.origin,
                  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
                  untilUtc: deviceInstant(range.until, time),
                })}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackProductEvent({ name: 'app_calendar_reminder_opened', props: { target: 'google' } })}
              >
                Google Calendar
              </ButtonLink>
            </div>
            <p className="text-sm text-role-muted leading-relaxed text-start">
              هر شب تا {formatPersianDate(range.until)}، آخرین روز باز فصل. ماه تازه که باز شد، یادآور قبلی را از
              تقویم پاک کن و دوباره اضافه کن. برای خاموش کردن هم فقط پاکش کن.
            </p>
          </>
        ) : (
          <p className="text-sm text-role-muted leading-relaxed text-start">با شروع فصل فعال می‌شود.</p>
        )}
      </Card>
    </section>
  );
};
