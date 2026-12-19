import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Lock, Swords } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, OptionButton, Progress, Spinner, TextArea } from '../../design-system';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import {
  civilDateInTimeZone,
  daysBetween,
  formatPersianDate,
  getDeviceTimeZone,
} from '../../../shared/utils/dateUtils';
import { GUIDE_PROGRAM, guideDayForCycleDay } from '../../../shared/offer/guideProgram';
import {
  GUIDE_LANDING_DAYS,
  canMarkGuideLessons,
  canReadGuideDay,
  resolveOfferStatus,
  type OfferStatus,
} from '../../../shared/offer/entitlement';
import {
  flushPendingGuideProgress,
  readCachedProgressList,
  sendGuideProgress,
  upsertCachedProgress,
} from './bootcampOfflineCache';

export interface BootcampViewProps {
  authToken?: string | null;
  isVip?: boolean;
  vipExpiresAt?: string | null;
  bootcampExpiresAt?: string | null;
  /** The active real cycle (never the sample); the guide follows its day number. */
  cycle?: { startDate: string; endDate: string } | null;
  logicalToday: string;
  onOpenPayment?: () => void;
  /** Opens the battlefield: the day is logged there, never by reading a lesson. */
  onLogToday?: () => void;
}

interface ServerAccess {
  isVip: boolean;
  vipExpiresAt: string | null;
  bootcampExpiresAt: string | null;
}

function persianDate(iso: string | null): string {
  if (!iso) return '';
  return formatPersianDate(civilDateInTimeZone(new Date(iso), getDeviceTimeZone()));
}

function statusBadge(offer: OfferStatus): string {
  if (offer.guide === 'landing') return 'دورهٔ فرود';
  if (offer.guide === 'preview') return 'پیش‌نمایش رایگان';
  return offer.plan === 'vip' ? 'دسترسی از اشتراک VIP' : 'اشتراک راهنما فعال';
}

export const BootcampView: React.FC<BootcampViewProps> = ({
  authToken,
  isVip = false,
  vipExpiresAt = null,
  bootcampExpiresAt = null,
  cycle = null,
  logicalToday,
  onOpenPayment,
  onLogToday,
}) => {
  const program = GUIDE_PROGRAM;
  const [serverAccess, setServerAccess] = useState<ServerAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [readMap, setReadMap] = useState<Record<number, boolean>>({});
  const [note, setNote] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const offer = useMemo(
    () =>
      resolveOfferStatus(
        serverAccess ?? { isVip, vipExpiresAt, bootcampExpiresAt }
      ),
    [serverAccess, isVip, vipExpiresAt, bootcampExpiresAt]
  );

  const cycleDay = useMemo(() => {
    if (!cycle || logicalToday < cycle.startDate || logicalToday > cycle.endDate) return null;
    return {
      day: daysBetween(cycle.startDate, logicalToday) + 1,
      length: daysBetween(cycle.startDate, cycle.endDate) + 1,
    };
  }, [cycle, logicalToday]);
  const todaysLesson = cycleDay ? guideDayForCycleDay(cycleDay.day, program) : null;

  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const todaysLessonEntry = todaysLesson ? program.days.find((d) => d.dayIndex === todaysLesson) : undefined;
  const defaultDay =
    todaysLessonEntry && canReadGuideDay(offer.guide, Boolean(todaysLessonEntry.isPreview))
      ? todaysLessonEntry.dayIndex
      : 1;
  // The cycle and server access arrive after mount; until the user picks a day, follow today's lesson.
  const selectedDay = pickedDay ?? defaultDay;

  const loadReadMap = useCallback(() => {
    const next: Record<number, boolean> = {};
    for (const item of readCachedProgressList()) {
      if (item.programId === program.id) next[item.dayIndex] = Boolean(item.completed);
    }
    setReadMap(next);
  }, [program.id]);

  useEffect(() => {
    loadReadMap();

    const onOffline = () => setOffline(true);
    const onOnline = () => {
      setOffline(false);
      if (authToken) void flushPendingGuideProgress(authToken).then(loadReadMap);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    async function hydrate() {
      if (!authToken) {
        setLoading(false);
        return;
      }
      try {
        await flushPendingGuideProgress(authToken);
        const res = await fetch('/api/bootcamp/me', { headers: { Authorization: `Bearer ${authToken}` } });
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            setServerAccess({
              isVip: Boolean(data.user.isVip),
              vipExpiresAt: data.user.vipExpiresAt ?? null,
              bootcampExpiresAt: data.user.bootcampExpiresAt ?? null,
            });
          }
          if (Array.isArray(data?.progress)) {
            for (const row of data.progress) {
              if (row.programId !== program.id) continue;
              upsertCachedProgress({
                programId: program.id,
                dayIndex: row.dayIndex,
                completed: Boolean(row.completed),
                completedAt: row.completedAt,
                note: row.note,
                revision: row.revision ?? 1,
              });
            }
          }
          loadReadMap();
        }
      } catch {
        setOffline(true);
      } finally {
        setLoading(false);
      }
    }

    void hydrate();
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [authToken, program.id, loadReadMap]);

  const day = program.days.find((d) => d.dayIndex === selectedDay);
  const canRead = day ? canReadGuideDay(offer.guide, Boolean(day.isPreview)) : false;
  const canMark = canMarkGuideLessons(offer.guide);
  const readCount = program.days.filter((d) => readMap[d.dayIndex]).length;

  async function markLessonRead() {
    if (!day || !canRead || !canMark) return;
    const entry = {
      programId: program.id,
      dayIndex: day.dayIndex,
      completed: true,
      completedAt: new Date().toISOString(),
      note: note.trim() || null,
      revision: 1,
    };
    setReadMap((prev) => ({ ...prev, [day.dayIndex]: true }));

    if (!authToken || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      upsertCachedProgress({ ...entry, pendingSync: true });
      setStatusMessage('علامت خواندن روی همین دستگاه ماند و با اتصال بعدی فرستاده می‌شود.');
      return;
    }
    const result = await sendGuideProgress(authToken, entry);
    if (result === 'saved') {
      upsertCachedProgress(entry);
      setStatusMessage('درس خوانده‌شده علامت خورد.');
    } else if (result === 'retry') {
      upsertCachedProgress({ ...entry, pendingSync: true });
      setStatusMessage('ارسال ممکن نشد؛ علامت روی همین دستگاه ماند و بعداً فرستاده می‌شود.');
    } else {
      setReadMap((prev) => ({ ...prev, [day.dayIndex]: false }));
      setStatusMessage('علامت خواندن این درس ثبت نشد.');
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="بارگذاری راهنما" />
      </div>
    );
  }

  return (
    <div className="w-full space-y-4" dir="rtl">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="heading-md text-role-primary">{program.title}</h1>
          <Badge intent="neutral">{statusBadge(offer)}</Badge>
          {offline ? <Badge intent="info">آفلاین</Badge> : null}
        </div>
        <p className="body-md text-role-secondary leading-relaxed text-start">{program.subtitle}</p>
      </header>

      <Card padding="lg" className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 shrink-0 radius-control surface-z2 flex items-center justify-center">
            <Swords className="w-4 h-4 text-role-secondary" aria-hidden />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            {cycleDay && todaysLesson ? (
              <>
                <h2 className="text-sm font-bold text-role-primary">
                  روز {toPersianDigits(cycleDay.day)} چرخه — درس امروز: روز {toPersianDigits(todaysLesson)}
                </h2>
                <p className="text-xs text-role-secondary leading-relaxed text-start">
                  خواندن درس روزت را ثبت نمی‌کند؛ روز فقط در میدان ثبت می‌شود.
                </p>
              </>
            ) : cycleDay ? (
              <>
                <h2 className="text-sm font-bold text-role-primary">
                  برنامهٔ راهنما ({toPersianDigits(program.durationDays)} درس) تمام شد؛ چرخه ادامه دارد
                </h2>
                <p className="text-xs text-role-secondary leading-relaxed text-start">
                  روز {toPersianDigits(cycleDay.day)} از {toPersianDigits(cycleDay.length)}. درس‌ها برای مرور باز می‌مانند و ثبت روز مثل قبل در میدان است.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-sm font-bold text-role-primary">راهنما همراه چرخه‌ات جلو می‌رود</h2>
                <p className="text-xs text-role-secondary leading-relaxed text-start">
                  با یک چرخهٔ فعال، درس هر روز با روز چرخه یکی می‌شود. ثبت روز همیشه در میدان است.
                </p>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {onLogToday ? (
            <Button variant="primary" size="md" onClick={onLogToday}>
              {cycleDay ? 'ثبت امروز در میدان' : 'رفتن به میدان'}
            </Button>
          ) : null}
          {todaysLesson && selectedDay !== todaysLesson ? (
            <Button variant="secondary" size="md" onClick={() => setPickedDay(todaysLesson)}>
              رفتن به درس امروز
            </Button>
          ) : null}
        </div>
      </Card>

      {offer.guide === 'preview' ? (
        <Alert intent="info" title="اشتراک راهنما">
          ثبت روزانه، چرخه‌ها، اهداف و همگام‌سازی برای همه رایگان است. اشتراک راهنما همهٔ درس‌ها را باز می‌کند؛
          پیش‌پرداخت با تمدید دستی و بدون برداشت خودکار.
          {onOpenPayment ? (
            <div className="pt-3">
              <Button variant="secondary" size="sm" onClick={onOpenPayment}>
                مشاهدهٔ اشتراک راهنما
              </Button>
            </div>
          ) : null}
        </Alert>
      ) : null}

      {offer.guide === 'landing' ? (
        <Alert intent="info" title="اشتراک راهنما تمام شده">
          درس‌ها تا {persianDate(offer.landingEndsAt)} ({toPersianDigits(offer.landingDaysLeft)} روز دیگر) خواندنی
          می‌مانند؛ علامت خواندن بسته است. ثبت روزانه و همهٔ داده‌هایت دست‌نخورده می‌ماند.
          {onOpenPayment ? (
            <div className="pt-3">
              <Button variant="secondary" size="sm" onClick={onOpenPayment}>
                تمدید دستی
              </Button>
            </div>
          ) : null}
        </Alert>
      ) : null}

      {offer.guide === 'full' && offer.endingSoon ? (
        <Alert intent="info" title={`${toPersianDigits(offer.daysLeft)} روز تا پایان اشتراک مانده`}>
          پایان: {persianDate(offer.endsAt)}. تمدید دستی است و خودکار برداشت نمی‌شود. پس از پایان،
          درس‌ها {toPersianDigits(GUIDE_LANDING_DAYS)} روز دیگر خواندنی می‌مانند.
        </Alert>
      ) : null}

      <Card padding="lg">
        <Progress
          label={`درس‌های خوانده‌شده (${toPersianDigits(readCount)} از ${toPersianDigits(program.durationDays)})`}
          value={readCount}
          max={program.durationDays}
          intent="neutral"
        />
      </Card>

      <Card padding="md">
        <div className="flex gap-2 overflow-x-auto py-1" role="group" aria-label="درس‌های راهنما">
          {program.days.map((d) => {
            const locked = !canReadGuideDay(offer.guide, Boolean(d.isPreview));
            const read = Boolean(readMap[d.dayIndex]);
            const isToday = d.dayIndex === todaysLesson;
            return (
              <OptionButton
                key={d.dayIndex}
                aria-pressed={selectedDay === d.dayIndex}
                aria-label={`روز ${toPersianDigits(d.dayIndex)}: ${d.title}${read ? '، خوانده‌شده' : ''}${locked ? '، قفل' : ''}${isToday ? '، درس امروز' : ''}`}
                disabled={locked}
                onClick={() => setPickedDay(d.dayIndex)}
                className={`min-w-12 min-h-11 px-3 inline-flex items-center justify-center gap-1 leading-none whitespace-nowrap shrink-0 ${isToday ? 'underline underline-offset-4' : ''}`}
              >
                <span>{toPersianDigits(d.dayIndex)}</span>
                {read ? <Check className="w-3.5 h-3.5" aria-hidden /> : null}
                {locked ? <Lock className="w-3.5 h-3.5" aria-hidden /> : null}
              </OptionButton>
            );
          })}
        </div>
      </Card>

      {day && canRead ? (
        <Card padding="xl" className="space-y-4">
          <div className="space-y-1">
            <p className="caption text-role-muted">روز {toPersianDigits(day.dayIndex)}</p>
            <h2 className="heading-sm text-role-primary">{day.title}</h2>
            <p className="body-md text-role-secondary leading-relaxed text-start">{day.summary}</p>
          </div>
          <div className="body-md text-role-primary leading-relaxed text-start whitespace-pre-wrap">{day.body}</div>
          <ul className="body-sm text-role-secondary space-y-2 list-disc ps-5">
            {day.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          {canMark ? (
            <div className="space-y-3">
              <label className="body-sm text-role-secondary block space-y-1">
                <span>یادداشت کوتاه دربارهٔ درس (اختیاری)</span>
                <TextArea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="w-full" />
              </label>
              <Button variant="secondary" size="md" onClick={markLessonRead} disabled={Boolean(readMap[day.dayIndex])}>
                {readMap[day.dayIndex] ? 'این درس خوانده شده' : 'این درس را خواندم'}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <EmptyState
          title="این درس با اشتراک راهنما باز می‌شود"
          description="درس روز اول و قوانین راهنما برای همه باز است."
          action={
            onOpenPayment ? (
              <Button variant="secondary" size="md" onClick={onOpenPayment}>
                مشاهدهٔ اشتراک راهنما
              </Button>
            ) : undefined
          }
        />
      )}

      <Card padding="lg" className="space-y-3">
        <h3 className="text-sm font-bold text-role-primary inline-flex items-center gap-2 leading-none">
          <BookOpen className="w-4 h-4 text-role-secondary" aria-hidden />
          قوانین راهنما
        </h3>
        <ul className="body-sm text-role-secondary space-y-2 list-disc ps-5">
          {program.rulesOverview.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <h3 className="text-sm font-bold text-role-primary">استاندارد اجرا</h3>
        <ul className="body-sm text-role-secondary space-y-2 list-disc ps-5">
          {program.scoringSummary.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </Card>

      {statusMessage ? <Alert intent="info" title={statusMessage} onClose={() => setStatusMessage(null)} /> : null}
    </div>
  );
};

export default BootcampView;
