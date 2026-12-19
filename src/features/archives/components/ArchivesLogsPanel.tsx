import React from 'react';
import { Award, AlertOctagon, CheckCircle2, ChevronDown, ChevronUp, Search, ShieldCheck, X } from 'lucide-react';
import { Button, OptionButton, TextField } from '../../../design-system';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import {
  ARCHIVE_STATUS_FILTERS,
  type ArchiveDayKind,
  type ArchiveDayRow,
  type ArchiveStatusFilter,
} from '../archiveLedger';

export interface ArchivesLogsPanelProps {
  rows: ArchiveDayRow[];
  totalPast: number;
  search: string;
  statusFilter: ArchiveStatusFilter;
  showAllLogs: boolean;
  /** The query asked for today, which this page does not list. */
  todayQuery: boolean;
  onSearch: (value: string) => void;
  onStatusFilter: (filter: ArchiveStatusFilter) => void;
  onToggleShowAll: (show: boolean) => void;
  onSelectDate: (date: string) => void;
  onOpenAutopsy: (row: ArchiveDayRow) => void;
}

const COLLAPSED_COUNT = 7;

function StatusPill({ kind, label }: { kind: ArchiveDayKind; label: string }) {
  const tone =
    kind === 'mastery'
      ? 'bg-reward-subtle border-reward-subtle text-reward'
      : kind === 'standard'
        ? 'bg-success-subtle border-success-subtle text-success'
        : kind === 'incomplete'
          ? 'bg-danger-subtle border-danger-subtle text-danger'
          : kind === 'reviewed'
            ? 'bg-resolved-subtle border-resolved-subtle text-resolved'
            : 'surface-z2 border-standard text-role-secondary';

  return (
    <span
      className={`entity-status-badge border ${tone}`}
    >
      {kind === 'mastery' ? <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      {kind === 'standard' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      {kind === 'incomplete' ? <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      {kind === 'reviewed' ? <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : null}
      <span className="whitespace-nowrap leading-none">{label}</span>
    </span>
  );
}

function ArchiveEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="surface-z1 border-standard radius-container p-6 text-center space-y-2">
      <p className="text-sm font-bold text-role-primary">{title}</p>
      <p className="text-xs text-role-secondary leading-relaxed">{description}</p>
    </div>
  );
}

/**
 * Search, labeled day status, and the past-day list.
 * Habit ticks stay on the battlefield; this list never renders them.
 */
export const ArchivesLogsPanel: React.FC<ArchivesLogsPanelProps> = ({
  rows,
  totalPast,
  search,
  statusFilter,
  showAllLogs,
  todayQuery,
  onSearch,
  onStatusFilter,
  onToggleShowAll,
  onSelectDate,
  onOpenAutopsy,
}) => {
  const narrowed = search.trim() !== '' || statusFilter !== 'all';
  const visible = showAllLogs || narrowed ? rows : rows.slice(0, COLLAPSED_COUNT);
  const hiddenCount = rows.length - visible.length;

  return (
    <div id="archives-logs" className="space-y-3">
      <div className="surface-z1 border-standard radius-container p-4 flex flex-col gap-3 shadow-raised">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-role-secondary absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <TextField
            type="text"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="جستجو در تاریخ، وضعیت، امتیاز یا یادداشت"
            className="ps-9 pe-9"
            aria-label="جستجو در سوابق"
          />
          {search.length > 0 ? (
            <Button
              variant="icon"
              type="button"
              onClick={() => onSearch('')}
              className="absolute inset-y-0 end-0 w-11 min-w-11 h-full focus-ring-tactical"
              title="پاک کردن جستجو"
              aria-label="پاک کردن جستجو"
            >
              <X className="w-4 h-4" />
            </Button>
          ) : null}
        </div>

        <div role="toolbar" aria-label="فیلتر وضعیت روز" className="flex flex-wrap items-center gap-2 w-full">
          {ARCHIVE_STATUS_FILTERS.map((filter) => {
            const isActive = statusFilter === filter.id;
            return (
              <OptionButton
                aria-pressed={isActive}
                key={filter.id}
                type="button"
                onClick={() => onStatusFilter(filter.id)}
                className={`shrink-0 min-h-11 text-xs px-3 py-2 whitespace-nowrap leading-none focus-ring-tactical touch-manipulation ${isActive ? 'font-bold' : ''}`}
              >
                {filter.label}
              </OptionButton>
            );
          })}
        </div>
      </div>

      <p className="px-1 text-xs text-role-secondary leading-relaxed">
        {narrowed || showAllLogs || rows.length <= COLLAPSED_COUNT
          ? `نمایش ${toPersianDigits(rows.length)} روز گذشته از ${toPersianDigits(totalPast)}`
          : `نمایش ${toPersianDigits(visible.length)} روز اخیر از ${toPersianDigits(rows.length)} روز گذشته`}
      </p>

      {rows.length === 0 ? (
        <ArchiveEmpty
          title={todayQuery ? 'ثبت امروز در میدان است' : totalPast === 0 ? 'هنوز روز گذشته‌ای نیست' : 'روزی با این فیلتر پیدا نشد'}
          description={
            todayQuery
              ? 'سوابق فقط روزهای گذشته را نشان می‌دهد. تیک امروز روی میدان است.'
              : totalPast === 0
                ? 'وقتی امروز بگذرد، وضعیت همان روز اینجا می‌ماند. تا آن وقت چیزی برای بستن نیست.'
                : 'جستجو یا فیلتر را عوض کن. وضعیت هر روز با نام خودش آمده، نه فقط با رنگ.'
          }
        />
      ) : (
        <div className="space-y-2">
          {visible.map((row) => (
            <article
              key={row.id}
              className="surface-z1 border-standard radius-container p-4 space-y-3 shadow-raised"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Button
                  variant="link"
                  type="button"
                  onClick={() => onSelectDate(row.date)}
                  className="font-bold text-xs text-start gap-2 focus-ring-tactical whitespace-nowrap"
                >
                  <span>{formatPersianDate(row.date, { withWeekday: true })}</span>
                </Button>
                <StatusPill kind={row.kind} label={row.label} />
              </div>

              {row.kind === 'unlogged' ? (
                <p className="text-xs text-role-secondary leading-relaxed">
                  برای این روز ثبتی نیست. هنوز نمی‌دانیم انجام شده یا نه.
                </p>
              ) : (
                <p className="text-xs text-role-secondary leading-relaxed">
                  {`${toPersianDigits(row.habitsCount)} از ۵ پایه`}
                  {row.mission && row.kind !== 'mastery' ? ' · ماموریت ویژه' : ''}
                  {` · ${toPersianDigits(row.score)} از ۱۰`}
                </p>
              )}

              {row.note || row.antidote ? (
                <div className="surface-z2 radius-control p-3 space-y-2">
                  {row.note ? (
                    <p className="text-xs text-role-secondary leading-relaxed">
                      <span className="font-bold text-role-primary">یادداشت: </span>
                      {row.note}
                      {row.failureTime ? ` (${toPersianDigits(row.failureTime)})` : ''}
                    </p>
                  ) : null}
                  {row.antidote ? (
                    <p className="text-xs text-role-secondary leading-relaxed">
                      <span className="font-bold text-role-primary">اقدام بعد: </span>
                      {row.antidote}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="flex items-center justify-start gap-2 flex-wrap">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => onSelectDate(row.date)}
                  className="min-h-11 text-xs px-3 whitespace-nowrap focus-ring-tactical"
                >
                  دیدن روز
                </Button>
                {row.canOpenAutopsy ? (
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={() => onOpenAutopsy(row)}
                    className="min-h-11 text-xs font-bold px-3 whitespace-nowrap focus-ring-tactical"
                  >
                    {row.kind === 'reviewed' ? 'دیدن کالبدشکافی' : 'کالبدشکافی'}
                  </Button>
                ) : null}
              </div>
            </article>
          ))}

          {!narrowed && hiddenCount > 0 ? (
            <Button
              variant="secondary"
              type="button"
              onClick={() => onToggleShowAll(true)}
              className="w-full min-h-11 px-4 font-bold text-xs inline-flex items-center justify-center gap-2 focus-ring-tactical whitespace-nowrap"
            >
              <span>{`نمایش همه (${toPersianDigits(rows.length)})`}</span>
              <ChevronDown className="w-4 h-4 text-role-secondary" aria-hidden="true" />
            </Button>
          ) : null}

          {!narrowed && showAllLogs && rows.length > COLLAPSED_COUNT ? (
            <Button
              variant="ghost"
              type="button"
              onClick={() => onToggleShowAll(false)}
              className="w-full min-h-11 px-4 text-xs inline-flex items-center justify-center gap-2 focus-ring-tactical whitespace-nowrap"
            >
              <span>فقط ۷ روز اخیر</span>
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
};
