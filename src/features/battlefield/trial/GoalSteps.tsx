import { CheckCircle2, Circle, CircleMinus, Star, Target } from 'lucide-react';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { Badge, Button, ButtonLink, Card, RowButton } from '../../../design-system';
import { OverflowMenu } from '../../../shared/components/overlay/OverflowMenu';

const steps = [
  { id: 'speaking', title: `${toPersianDigits(20)} دقیقه مکالمه`, goal: 'آمادگی برای آیلتس' },
  { id: 'portfolio', title: 'طراحی یک صفحه', goal: 'تکمیل نمونه‌کارها' },
];

type Checkin = 'done' | 'missed' | 'unlogged';
type Step = typeof steps[number] & { status: Checkin };

export function sampleSteps(state: string): Step[] {
  const due = state === 'no-goal' ? [] : state === 'single' ? steps.slice(0, 1) : steps;
  return due.map(step => ({ ...step, status: state === 'mastery' && step === steps[0] ? 'done' : 'unlogged' }));
}

export function GoalSteps({ due, focus, locked, onCheck, onPin }: {
  due: Step[];
  focus: string | undefined;
  locked: boolean;
  onCheck: (id: string, status: Checkin) => void;
  onPin: (id: string) => void;
}) {
  if (!due.length) {
    return (
      <p className="text-role-secondary text-sm leading-relaxed text-start px-1">
        برای فعال شدن مأموریت امروز،{' '}
        <ButtonLink variant="link" className="relative hit-y-44 whitespace-nowrap font-semibold" href="/goals">
          یک هدف برای این فصل تعریف کن.
        </ButtonLink>
      </p>
    );
  }
  const ordered = [...due].sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
  return (
    <section aria-labelledby="steps-heading">
      <Card padding="md">
        <div className="flex items-center justify-between gap-2 mb-2 px-1">
          <h2 id="steps-heading" className="inline-flex items-center gap-2 font-bold text-base">
            <Target className="size-5 text-role-secondary" aria-hidden />گام‌های هدف امروز
          </h2>
          <span className="text-xs text-role-muted font-mono">
            {toPersianDigits(due.filter(step => step.status === 'done').length)} از {toPersianDigits(due.length)}
          </span>
        </div>
        <ul className="space-y-1">
          {ordered.map(({ title, goal, status, id }) => {
            const pinned = id === focus;
            const done = status === 'done';
            const missed = status === 'missed';
            const actions = [
              { id: 'missed', label: 'نشد', onSelect: () => onCheck(id, 'missed') },
              { id: 'unlogged', label: 'ثبت‌نشده', onSelect: () => onCheck(id, 'unlogged') },
            ];
            const choose = 'انتخاب به‌عنوان مأموریت امروز';
            if (!pinned) actions.push({ id: 'pin', label: choose, onSelect: () => onPin(id) });
            return (
              <li key={id} className={`flex items-center radius-control ${pinned ? 'surface-z2' : ''}`}>
                <RowButton
                  disabled={locked} aria-pressed={done}
                  className="flex flex-1 min-w-0 items-center gap-3 px-3 py-2 sm:py-3 radius-control focus-ring-neutral text-start touch-manipulation"
                  onClick={() => onCheck(id, done ? 'unlogged' : 'done')}
                >
                  {done ? <CheckCircle2 aria-hidden className="size-6 shrink-0 icon-success" />
                    : missed ? <CircleMinus aria-hidden className="size-6 shrink-0 icon-role-subtle" />
                    : <Circle aria-hidden className="size-6 shrink-0 icon-role-subtle" />}
                  <span className="flex flex-col items-start gap-1">
                    <span className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1">
                      <span className="font-semibold text-sm">{title}</span>
                      {pinned && (
                        <Badge intent="reward" className="select-none cursor-default pointer-events-none whitespace-nowrap">
                          <Star className="size-3.5" aria-hidden />مأموریت امروز
                        </Badge>
                      )}
                    </span>
                    <span className="text-role-muted text-xs">{goal}{missed && ' · نشد'}</span>
                  </span>
                </RowButton>
                {!locked && !pinned && (
                  <Button variant="icon" className="size-11 shrink-0 inline-flex items-center justify-center radius-control"
                    aria-label={`${choose}: ${title}`} title={choose} onClick={() => onPin(id)}>
                    <Star aria-hidden className="size-4" />
                  </Button>
                )}
                {!locked && <OverflowMenu label={`گزینه‌های ${title}`} items={actions} placement="above" />}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
