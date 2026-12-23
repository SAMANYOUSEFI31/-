import React from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { Button, OptionButton, TextField, Card, EmptyState, List, ListRow, RowButton } from '../../../design-system';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { PILLAR_COUNT } from '../../../../shared/engine/bushidoCalculations';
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

/** Day glyph shared with the «مسیر» day map: archive kinds map to the same states. */
function DayGlyph({ kind }: { kind: ArchiveDayKind }) {
  return (
    <span className="ds-row-item__chip">
      <span className="ds-day-cell" data-state={kind} aria-hidden="true" />
    </span>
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
      <Card className="flex flex-col gap-3">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-role-secondary absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <TextField
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="جستجو در تاریخ، وضعیت یا یادداشت"
            className="ps-9 pe-9"
            aria-label="جستجو در سوابق"
          />
          {search.length > 0 ? (
            <Button
              variant="icon"
              type="button"
              onClick={() => onSearch('')}
              className="absolute inset-y-0 end-0"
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
              >
                {filter.label}
              </OptionButton>
            );
          })}
        </div>
      </Card>

      <p className="px-1 text-xs text-role-secondary leading-relaxed">
        {narrowed || showAllLogs || rows.length <= COLLAPSED_COUNT
          ? `نمایش ${toPersianDigits(rows.length)} روز گذشته از ${toPersianDigits(totalPast)}`
          : `نمایش ${toPersianDigits(visible.length)} روز اخیر از ${toPersianDigits(rows.length)} روز گذشته`}
      </p>

      {rows.length === 0 ? (
        <EmptyState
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
          {/* List page type (ADR-039): one card, one row per day; the row opens the day, the
              autopsy is the row's one extra action. State = glyph + its word (not color alone). */}
          <Card>
            <List aria-label="روزهای گذشته">
              {visible.map((row) => (
                <ListRow key={row.id}>
                  <RowButton layout="item" onClick={() => onSelectDate(row.date)}>
                    <DayGlyph kind={row.kind} />
                    <span className="ds-row-item__text w-full">
                      <span className="ds-row-item__heading">
                        <span className="ds-row-item__title">{formatPersianDate(row.date, { withWeekday: true })}</span>
                        <span className="ds-row-item__meta">{row.label}</span>
                      </span>
                      <span className="ds-row-item__meta">
                        {row.kind === 'unlogged'
                          ? 'ثبتی نیست؛ نمی‌دانیم انجام شده یا نه.'
                          : `${toPersianDigits(row.pillarsDoneCount)} از ${toPersianDigits(PILLAR_COUNT)} پایه${row.kind === 'mastery' ? '، مأموریت امروز انجام شد' : ''}`}
                      </span>
                      {row.note ? (
                        <span className="ds-row-item__meta">
                          یادداشت: {row.note}
                          {row.failureTime ? ` (${toPersianDigits(row.failureTime)})` : ''}
                        </span>
                      ) : null}
                      {row.antidote ? <span className="ds-row-item__meta">اقدام بعد: {row.antidote}</span> : null}
                    </span>
                  </RowButton>
                  {row.canOpenAutopsy ? (
                    <Button variant="ghost" type="button" onClick={() => onOpenAutopsy(row)}>
                      {row.kind === 'reviewed' ? 'دیدن کالبدشکافی' : 'کالبدشکافی'}
                    </Button>
                  ) : null}
                </ListRow>
              ))}
            </List>
          </Card>

          {!narrowed && hiddenCount > 0 ? (
            <Button
              variant="secondary"
              type="button"
              onClick={() => onToggleShowAll(true)}
              className="w-full"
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
              className="w-full"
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
