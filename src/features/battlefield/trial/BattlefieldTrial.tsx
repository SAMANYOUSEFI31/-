import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Circle, Dumbbell, Layers,
  MoonStar, NotebookPen, Plus, Undo2,
} from 'lucide-react';
import {
  addDaysToDate, formatPersianDate, getLogicalTodayDate, getRelativeDateLabel, hourInTimeZone,
} from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { Button, CardButton, TextArea } from '../../../design-system';
import { Disclosure } from '../../../shared/components/layout/Disclosure';
import { useUndoNotice } from '../../goals/UndoNotice';
import { resolveBattlefieldArrowDayDelta } from '../dayNavKeyboard';
import { DayStatus } from './DayStatus';
import { GoalSteps, sampleSteps } from './GoalSteps';

const pillars = [
  { title: 'تنظیم خواب', Icon: MoonStar },
  { title: 'ورزش روزانه', Icon: Dumbbell },
  { title: 'مطالعه', Icon: BookOpen },
  { title: 'ژورنال‌نویسی', Icon: NotebookPen },
];
const scenario = new URLSearchParams(location.search).get('state') ?? 'empty';
const cutoff = 3;
const zone = 'Asia/Tehran';

function sampleDay(state: string) {
  const count = state === 'mastery' || state === 'standard' ? 4 : state === 'half' ? 2 : 0;
  const due = sampleSteps(state);
  return {
    checked: pillars.map((_, i) => i < count),
    due,
    focus: due[0]?.id,
  };
}

function DayNote({ date, locked }: { date: string; locked: boolean }) {
  const key = `trial:note:${scenario}:${date}`;
  const [text, setText] = useState(() => {
    try { return sessionStorage.getItem(key) ?? ''; } catch { return ''; }
  });
  const [failed, setFailed] = useState(false);
  // Keep the whole editor above the bottom navigation when explicitly expanded.
  const reveal = useCallback((element: HTMLParagraphElement | null) => {
    if (document.activeElement?.id === 'day-note') element?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <Disclosure id="day-note" defaultOpen={Boolean(text)} summary={
      <span className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-role-secondary">
        {text ? <NotebookPen aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}
        یادداشت روز
      </span>
    }>
      <TextArea aria-label="یادداشت روز" rows={3} readOnly={locked} value={text}
        placeholder="چه چیزی از امروز یادت بماند؟"
        onChange={e => {
          const value = e.currentTarget.value;
          setText(value);
          try {
            sessionStorage.setItem(key, value);
            setFailed(false);
          } catch { setFailed(true); }
        }}
      />
      <p ref={reveal} role="status" className="text-xs mt-2 leading-relaxed text-role-muted">
        {failed ? 'ذخیره نشد. پیش از تغییر روز، متن را کپی کن.' : text ? 'در همین برگه ذخیره شد.' : 'فقط در همین برگه ذخیره می‌شود.'}
      </p>
    </Disclosure>
  );
}

export function BattlefieldTrial() {
  const [now, setNow] = useState(() => new Date());
  const today = getLogicalTodayDate(cutoff, now, zone);
  const [offset, setOffset] = useState(0);
  const date = addDaysToDate(today, offset);
  const locked = offset > 0 || offset < -2;
  const [days, setDays] = useState<Record<string, ReturnType<typeof sampleDay>>>(() => ({ [today]: sampleDay(scenario) }));
  const day = days[date] ?? sampleDay(scenario === 'no-goal' ? 'no-goal' : 'empty');
  const count = day.checked.filter(Boolean).length;
  const focus = day.due.length === 1 ? day.due[0].id : day.focus;
  const mastery = count === 4 && day.due.some(step => step.id === focus && step.status === 'done');
  const { notice, show, clear } = useUndoNotice();
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[role="menu"]')) return;
      const delta = resolveBattlefieldArrowDayDelta(event);
      if (delta) {
        event.preventDefault();
        setOffset(previous => previous + delta);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  useEffect(() => clear(), [date, clear]);

  function update(changes: Partial<typeof day>) {
    setDays(previous => ({ ...previous, [date]: { ...(previous[date] ?? day), ...changes } }));
  }
  function toggle(index: number) {
    update({ checked: day.checked.map((checked, i) => i === index ? !checked : checked) });
    show(pillars[index].title, () => update({ checked: day.checked }));
  }
  return (
    <div className="flex flex-col gap-4 pt-2"
      onTouchStart={e => {
        const point = e.touches[0];
        touch.current = e.touches.length === 1 && !(e.target as HTMLElement).closest('textarea, [role="menu"]')
          ? { x: point.clientX, y: point.clientY } : null;
      }}
      onTouchEnd={e => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.25) setOffset(offset + (dx < 0 ? 1 : -1));
      }}
    >
      <nav aria-label="انتخاب روز" className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" aria-label="روز قبل" onClick={() => setOffset(offset - 1)}>
          <ChevronRight className="size-5" aria-hidden /><span className="hidden sm:inline">روز قبل</span>
        </Button>
        <div className="text-center" aria-live="polite">
          <h1 className="text-lg font-bold">{offset === 0 ? 'روز جاری میدان' : getRelativeDateLabel(date, today)}</h1>
          <p className="text-role-secondary text-sm">{formatPersianDate(date, { withWeekday: true })}</p>
          {!offset && hourInTimeZone(now, zone) < cutoff && (
            <p className="mt-1 text-role-muted text-xs">تا {toPersianDigits(cutoff)} بامداد روز قبل باز است</p>
          )}
        </div>
        <Button variant="secondary" size="sm" aria-label="روز بعد" onClick={() => setOffset(offset + 1)}>
          <span className="hidden sm:inline">روز بعد</span><ChevronLeft className="size-5" aria-hidden />
        </Button>
        {offset !== 0 && (
          <div className="w-full">
            <Button variant="link" size="sm" onClick={() => setOffset(0)}>پرش به روز جاری</Button>
          </div>
        )}
      </nav>

      <DayStatus count={count} mastery={mastery} hasGoals={day.due.length > 0} locked={locked} />
      <section aria-labelledby="pillars-heading">
        <div className="flex gap-2 items-center justify-between min-h-11 -mt-2 sm:mt-0">
          <h2 id="pillars-heading" className="inline-flex items-center gap-2 text-base font-bold">
            <Layers className="size-5 text-role-secondary" aria-hidden />چهار پایهٔ روزانه
          </h2>
          <div role="status">
            {notice && (
              <Button variant="ghost" size="sm" aria-label={`بازگردانی ${notice.message}`}
                onClick={() => { notice.undo(); clear(); }}>
                <Undo2 className="size-4" aria-hidden />بازگردانی
              </Button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 @xl:grid-cols-4 gap-2 sm:gap-3 mt-1">
          {pillars.map(({ title, Icon }, index) => {
            const checked = day.checked[index];
            return (
              <CardButton key={title} aria-pressed={checked} disabled={locked} onClick={() => toggle(index)}
                className={`entity-card-habit grid grid-cols-2 items-center gap-2 p-3 text-start focus-ring-neutral
                  @xs:flex @xs:px-2 @xs:gap-1 @sm:gap-2 @xl:grid @xl:p-4 @xl:gap-y-4 ${checked ? 'is-checked-standard' : ''}`}>
                <span className={`inline-flex size-10 shrink-0 items-center justify-center radius-control ${checked ? 'bg-success-subtle icon-success' : 'bg-neutral-subtle icon-role-default'}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="ms-auto @xs:order-last @xl:order-none">
                  {checked ? <CheckCircle2 className="size-5 @sm:size-6 icon-success" aria-hidden />
                    : <Circle className="size-5 @sm:size-6 icon-role-subtle" aria-hidden />}
                </span>
                <span className="col-span-2 text-sm font-bold whitespace-nowrap @xs:flex-1 @xs:text-center @xl:text-start">{title}</span>
              </CardButton>
            );
          })}
        </div>
      </section>
      <GoalSteps due={day.due} focus={focus} locked={locked}
        onCheck={(id, status) => update({ due: day.due.map(step => step.id === id ? { ...step, status } : step) })}
        onPin={id => update({ focus: id })}
      />
      <DayNote key={date} date={date} locked={locked} />
    </div>
  );
}
