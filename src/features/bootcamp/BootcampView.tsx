import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Progress, Spinner } from '../../design-system';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import {
  BOOTCAMP_PROGRAM_V1,
  BootcampDayContent,
  getBootcampProgram,
} from './content/guide21';
import {
  BOOTCAMP_MONTHLY_PLAN_ID,
  canAccessBootcampDay,
  resolveBootcampEntitlement,
} from './entitlement';
import {
  cacheBootcampEntitlement,
  cacheBootcampProgram,
  enqueueBootcampProgressMutation,
  readCachedBootcampEntitlement,
  readCachedBootcampProgram,
  readCachedProgressList,
  upsertCachedProgress,
} from './bootcampOfflineCache';

export interface BootcampViewProps {
  authToken?: string | null;
  isVip?: boolean;
  vipExpiresAt?: string | null;
  bootcampExpiresAt?: string | null;
  onOpenPayment?: (planId?: string) => void;
}

export const BootcampView: React.FC<BootcampViewProps> = ({
  authToken,
  isVip = false,
  vipExpiresAt = null,
  bootcampExpiresAt = null,
  onOpenPayment,
}) => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [serverExpiresAt, setServerExpiresAt] = useState<string | null>(bootcampExpiresAt);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [progressMap, setProgressMap] = useState<Record<number, boolean>>({});
  const [note, setNote] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const program = useMemo(() => readCachedBootcampProgram() ?? getBootcampProgram(), []);

  const entitlement = useMemo(() => {
    const live = resolveBootcampEntitlement({
      isVip,
      vipExpiresAt,
      bootcampExpiresAt: serverExpiresAt ?? bootcampExpiresAt,
    });
    if (!live.entitled && offline) {
      const cached = readCachedBootcampEntitlement();
      if (cached?.entitled) {
        return { ...live, entitled: true, reason: cached.reason as any, previewOnly: false };
      }
    }
    return live;
  }, [isVip, vipExpiresAt, serverExpiresAt, bootcampExpiresAt, offline]);

  useEffect(() => {
    cacheBootcampProgram(BOOTCAMP_PROGRAM_V1);
    const cachedProgress = readCachedProgressList().filter((p) => p.programId === program.id);
    const mapFromCache: Record<number, boolean> = {};
    for (const item of cachedProgress) mapFromCache[item.dayIndex] = Boolean(item.completed);
    setProgressMap(mapFromCache);

    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    async function hydrate() {
      setLoading(true);
      try {
        if (!authToken) {
          setLoading(false);
          return;
        }
        const res = await fetch('/api/bootcamp/me', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.entitlement?.expiresAt) setServerExpiresAt(data.entitlement.expiresAt);
          cacheBootcampEntitlement({
            entitled: Boolean(data?.entitlement?.entitled),
            expiresAt: data?.entitlement?.expiresAt ?? null,
            reason: data?.entitlement?.reason ?? 'none',
            cachedAt: new Date().toISOString(),
          });
          if (Array.isArray(data?.progress)) {
            const next: Record<number, boolean> = { ...mapFromCache };
            for (const row of data.progress) {
              next[row.dayIndex] = Boolean(row.completed);
              upsertCachedProgress({
                programId: program.id,
                dayIndex: row.dayIndex,
                completed: Boolean(row.completed),
                completedAt: row.completedAt,
                note: row.note,
                revision: row.revision ?? 1,
              });
            }
            setProgressMap(next);
          }
        }
      } catch {
        setOffline(true);
      } finally {
        setLoading(false);
      }
    }

    hydrate();
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [authToken, program.id]);

  const day: BootcampDayContent | undefined = program.days.find((d) => d.dayIndex === selectedDay);
  const canRead = day
    ? canAccessBootcampDay(day.dayIndex, entitlement.entitled, Boolean(day.isPreview))
    : false;

  const completedCount = program.days.filter((d) => progressMap[d.dayIndex]).length;

  async function markDayComplete() {
    if (!day || !canRead || !entitlement.entitled) return;
    const entry = {
      programId: program.id,
      dayIndex: day.dayIndex,
      completed: true,
      completedAt: new Date().toISOString(),
      note: note.trim() || null,
      revision: 1,
    };

    setProgressMap((prev) => ({ ...prev, [day.dayIndex]: true }));
    upsertCachedProgress(entry);

    if (!navigator.onLine || !authToken) {
      enqueueBootcampProgressMutation(entry);
      setStatusMessage('پیشرفت به‌صورت آفلاین ذخیره شد و پس از اتصال همگام می‌شود.');
      return;
    }

    try {
      const res = await fetch('/api/bootcamp/progress', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(entry),
      });
      if (!res.ok) throw new Error('progress_failed');
      setStatusMessage('پیشرفت روز ثبت شد.');
    } catch {
      enqueueBootcampProgressMutation(entry);
      setStatusMessage('ثبت آنلاین ممکن نشد؛ در صف آفلاین قرار گرفت.');
    }
  }

  if (loading) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', paddingBlock: 'var(--stack-3xl)' }}>
        <Spinner label="بارگذاری بوت‌کمپ" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-3 sm:px-4 pb-28 pt-4 space-y-4" dir="rtl">
      <header className="space-y-2">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--inline-sm)', alignItems: 'center' }}>
          <h1 className="heading-md">{program.title}</h1>
          <Badge intent={entitlement.entitled ? 'success' : 'warning'} emphasis="subtle">
            {entitlement.entitled
              ? entitlement.inGrace
                ? 'مهلت ارفاقی فعال'
                : entitlement.reason === 'vip'
                  ? 'دسترسی از مسیر سامورایی VIP'
                  : 'اشتراک ماهانه فعال'
              : 'پیش‌نمایش رایگان'}
          </Badge>
          {offline ? <Badge intent="info">آفلاین</Badge> : null}
        </div>
        <p className="body-md" style={{ color: 'var(--text-subtle)' }}>{program.subtitle}</p>
      </header>

      <Card padding="lg">
        <Progress
          label={`پیشرفت دوره (${toPersianDigits(completedCount)} از ${toPersianDigits(program.durationDays)})`}
          value={completedCount}
          max={program.durationDays}
          intent="brand"
          showValue
        />
      </Card>

      {!entitlement.entitled ? (
        <Alert intent="info" title="دسترسی کامل با اشتراک ماهانه بوت‌کمپ">
          روز ۱ و خلاصه قوانین رایگان است. برای ۲۱ روز کامل، پیشرفت همگام و کش آفلاین، اشتراک ماهانه را فعال کن.
          <div style={{ marginBlockStart: 'var(--stack-md)' }}>
            <Button variant="primary" glow onClick={() => onOpenPayment?.(BOOTCAMP_MONTHLY_PLAN_ID)}>
              فعال‌سازی اشتراک ماهانه بوت‌کمپ
            </Button>
          </div>
        </Alert>
      ) : null}

      <Card padding="md">
        <div style={{ display: 'flex', gap: 'var(--inline-xs)', overflowX: 'auto', paddingBlock: 'var(--stack-xs)' }}>
          {program.days.map((d) => {
            const locked = !canAccessBootcampDay(d.dayIndex, entitlement.entitled, Boolean(d.isPreview));
            const done = Boolean(progressMap[d.dayIndex]);
            return (
              <button
                key={d.dayIndex}
                type="button"
                className={`bsh-btn bsh-btn--sm ${selectedDay === d.dayIndex ? 'bsh-btn--primary' : 'bsh-btn--secondary'}`}
                style={{ minInlineSize: '3rem' }}
                disabled={locked && selectedDay !== d.dayIndex}
                onClick={() => setSelectedDay(d.dayIndex)}
                title={locked ? 'قفل — نیاز به اشتراک' : d.title}
              >
                {toPersianDigits(d.dayIndex)}
                {done ? ' ✓' : locked ? ' 🔒' : ''}
              </button>
            );
          })}
        </div>
      </Card>

      {day && canRead ? (
        <Card padding="xl" className="space-y-4">
          <div>
            <p className="caption" style={{ color: 'var(--text-subtlest)' }}>روز {toPersianDigits(day.dayIndex)}</p>
            <h2 className="heading-sm">{day.title}</h2>
            <p className="body-md" style={{ color: 'var(--text-subtle)', marginBlockStart: 'var(--stack-sm)' }}>
              {day.summary}
            </p>
          </div>
          <div className="body-md" style={{ whiteSpace: 'pre-wrap', color: 'var(--text-default)' }}>
            {day.body}
          </div>
          <ul className="body-sm space-y-2" style={{ color: 'var(--text-subtle)', paddingInlineStart: 'var(--inset-lg)' }}>
            {day.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          {entitlement.entitled ? (
            <div className="space-y-3">
              <label className="body-sm" style={{ display: 'block', color: 'var(--text-subtle)' }}>
                یادداشت کوتاه اجرا (اختیاری)
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  className="body-md"
                  style={{
                    display: 'block',
                    width: '100%',
                    marginBlockStart: 'var(--stack-xs)',
                    padding: 'var(--inset-md)',
                    borderRadius: 'var(--radius-control)',
                    border: 'var(--border-width-thin) solid var(--border-input)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-default)',
                  }}
                />
              </label>
              <Button variant="primary" onClick={markDayComplete} disabled={Boolean(progressMap[day.dayIndex])}>
                {progressMap[day.dayIndex] ? 'این روز ثبت شده' : 'ثبت تکمیل روز'}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <EmptyState
          title="این روز قفل است"
          description="با اشتراک ماهانه بوت‌کمپ یا عضویت سامورایی VIP تمام روزهای دوره باز می‌شود."
          action={
            <Button variant="primary" onClick={() => onOpenPayment?.(BOOTCAMP_MONTHLY_PLAN_ID)}>
              مشاهده اشتراک ماهانه
            </Button>
          }
        />
      )}

      <Card padding="lg" className="space-y-3">
        <h3 className="heading-xs">قوانین دوره (مرجع)</h3>
        <ul className="body-sm space-y-2" style={{ color: 'var(--text-subtle)', paddingInlineStart: 'var(--inset-lg)' }}>
          {program.rulesOverview.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <h3 className="heading-xs">امتیاز — خلاصه</h3>
        <ul className="body-sm space-y-2" style={{ color: 'var(--text-subtle)', paddingInlineStart: 'var(--inset-lg)' }}>
          {program.scoringSummary.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <h3 className="heading-xs">جون‌ها — فعلاً فقط مستند</h3>
        <ul className="body-sm space-y-2" style={{ color: 'var(--text-subtle)', paddingInlineStart: 'var(--inset-lg)' }}>
          {program.livesSummary.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </Card>

      {statusMessage ? <Alert intent="success" title={statusMessage} onClose={() => setStatusMessage(null)} /> : null}
    </div>
  );
};

export default BootcampView;
