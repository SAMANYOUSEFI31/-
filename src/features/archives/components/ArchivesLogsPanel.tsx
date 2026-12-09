import React from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { soundFX } from '../../../utils/audioEffects';
import { computeDailyProperties } from '../../../engine/bushidoCalculations';
import {
  Search, X, ChevronDown, ChevronUp, CheckCircle2, AlertOctagon, Flame, Award, Target,
  Sun, Dumbbell, BookOpen, PenTool, Briefcase, Clock, AlertTriangle,
  Calendar, FileBadge, Check, ChevronLeft
} from 'lucide-react';

export interface ArchivesLogsPanelProps {
  [key: string]: any;
}

export const ArchivesLogsPanel: React.FC<ArchivesLogsPanelProps> = (props) => {
  const {
    filteredLogs,
    logicalToday,
    logs,
    onOpenAutopsy,
    onSelectDate,
    search,
    setSearch,
    setShowAllLogs,
    setStatusFilter,
    showAllLogs,
    statusFilter
  } = props;

  return (
    <>
      {/* 2. Archives Table & Mobile Card View */}
      <div className="space-y-3 sm:space-y-4">
        {/* Controls: Search & Filter Tabs */}
        <div className="surface-z1 border-standard radius-card p-3 sm:p-4 flex flex-col gap-2.5 sm:gap-3 shadow-subtle">
          {/* Search Box with Clear Button */}
          <div className="relative w-full">
            <Search className="w-4 h-4 text-role-secondary absolute right-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="جستجو در روز، تاریخ، امتیاز، وضعیت، عادات، علت شکست..."
              className="w-full surface-z0 border-standard radius-component pr-9 pl-9 py-2.5 min-h-[44px] text-xs text-role-primary placeholder:text-role-secondary focus:outline-none focus:border-[var(--color-input-border-focus)] focus-ring-neutral transition-colors"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute inset-y-0 left-0 w-11 min-w-[44px] flex items-center justify-center text-role-secondary hover:text-role-primary transition-colors cursor-pointer touch-manipulation focus-ring-tactical"
                title="پاک کردن جستجو"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter pills wrap — no clipped horizontal strip */}
          <div
            role="toolbar"
            aria-label="فیلتر وضعیت روز"
            className="flex flex-wrap items-center gap-1.5 w-full"
          >
            {[
              { id: 'all', label: 'همه' },
              { id: 'standard', label: 'تعهد کامل' },
              { id: 'burned_unresolved', label: 'بدهی باز' },
              { id: 'burned_resolved', label: 'کالبدشکافی' }
            ].map(f => {
              const isActive = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    soundFX.playCheck();
                    setStatusFilter(f.id);
                  }}
                  className={`shrink-0 min-h-[40px] sm:min-h-[44px] text-xs px-3 py-2 radius-component border whitespace-nowrap transition-colors cursor-pointer active:scale-[0.98] leading-none focus-ring-tactical touch-manipulation ${
                    isActive
                      ? 'surface-z2 border-standard text-role-primary font-bold shadow-subtle'
                      : 'surface-z0 border-standard text-role-secondary hover:text-role-primary hover:border-[var(--color-border-hover)]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Count summary & 7-Day View Notice */}
        <div className="px-1 text-micro text-role-secondary flex items-center justify-between">
          <span>
            {search.trim() || statusFilter !== 'all' || showAllLogs || filteredLogs.length <= 7
              ? `نمایش ${toPersianDigits(filteredLogs.length)} رکورد در این چرخه`
              : `نمایش ${toPersianDigits(Math.min(7, filteredLogs.length))} روز اخیر از مجموع ${toPersianDigits(filteredLogs.length)} روز`}
          </span>
          {!showAllLogs && !search.trim() && statusFilter === 'all' && filteredLogs.length > 7 && (
            <button
              type="button"
              onClick={() => {
                soundFX.playCheck();
                setShowAllLogs(true);
              }}
              className="text-amber hover:brightness-110 font-bold inline-flex items-center gap-1 cursor-pointer transition text-micro"
            >
              <span>نمایش همه ({toPersianDigits(filteredLogs.length)})</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 1. Mobile Card View (< md) */}
        <div className="block md:hidden space-y-2.5 w-full max-w-full">
          {filteredLogs.length === 0 ? (
            <div className="surface-z1 border-standard radius-card p-6 text-center text-role-muted text-xs">
              هیچ رکوردی مطابق جستجو و فیلتر جاری یافت نشد.
            </div>
          ) : (
            <>
              {(showAllLogs || search.trim() !== '' || statusFilter !== 'all' ? filteredLogs : filteredLogs.slice(0, 7)).map(l => {
                const computed = computeDailyProperties(l, logs, logicalToday);
                const isToday = l.date === logicalToday;

                return (
                  <div
                    key={l.id}
                    className={`surface-z1 border radius-card p-3 sm:p-3.5 space-y-2.5 shadow-subtle transition ${
                      isToday 
                        ? 'border-rose-subtle bg-rose-subtle' 
                        : 'border-standard'
                    }`}
                  >
                    {/* Top row: Date & Score & Status */}
                    <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
                      <button
                        onClick={() => onSelectDate(l.date)}
                        className="flex items-center gap-1.5 font-bold text-xs text-role-primary hover:text-amber cursor-pointer text-right transition shrink-0"
                      >
                        <Calendar className="w-3.5 h-3.5 text-role-muted shrink-0" />
                        <span className="whitespace-nowrap sm:hidden">{formatPersianDate(l.date, { short: true })}</span>
                        <span className="whitespace-nowrap hidden sm:inline">{formatPersianDate(l.date, { withWeekday: true })}</span>
                        {isToday && (
                          <span className="bg-rose-subtle text-rose text-micro px-1.5 py-0.5 radius-badge font-bold whitespace-nowrap">
                            امروز
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`font-bold text-micro font-mono surface-z0 px-2 py-0.5 radius-control border-standard shrink-0 whitespace-nowrap ${
                          computed.score === 10
                            ? 'text-amber font-black'
                            : computed.isStandard
                            ? 'text-emerald font-bold'
                            : 'text-role-secondary'
                        }`}>
                          {toPersianDigits(computed.score)} / ۱۰
                        </span>

                        <span className={`h-6 px-2 radius-control text-micro font-bold border inline-flex items-center gap-1 shadow-subtle select-none pointer-events-none cursor-default shrink-0 whitespace-nowrap ${
                          computed.statusType === 'standard'
                            ? 'bg-emerald-subtle border-emerald-subtle text-emerald'
                            : computed.statusType === 'burned_resolved'
                            ? 'surface-z2 border-standard text-role-secondary'
                            : 'bg-debt-subtle border-debt-subtle text-debt animate-pulse'
                        }`}>
                          {computed.statusType === 'standard' && <CheckCircle2 className="w-3 h-3" />}
                          {computed.statusType === 'burned_resolved' && <FileBadge className="w-3 h-3 text-role-muted" />}
                          {computed.statusType === 'burned_unresolved' && <AlertTriangle className="w-3 h-3" />}
                          <span>
                            {computed.statusType === 'standard' && 'تعهد کامل'}
                            {computed.statusType === 'burned_resolved' && 'حل‌شده'}
                            {computed.statusType === 'burned_unresolved' && 'بدهی باز'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Habits & Special Mission Row */}
                    <div className="surface-z0 p-2 radius-component border-standard flex items-center justify-between flex-wrap gap-2">
                      <span className="text-micro text-role-secondary font-bold">۵ پایه و ماموریت:</span>
                      <div className="flex items-center gap-1">
                        {[
                          { k: 'wakeUp', title: 'تنظیم خواب', done: l.wakeUp },
                          { k: 'workout', title: 'ورزش روزانه', done: l.workout },
                          { k: 'study', title: 'مطالعه', done: l.study },
                          { k: 'journal', title: 'ژورنال', done: l.journal },
                          { k: 'hardTask', title: 'عادت پنجم', done: l.hardTask }
                        ].map(h => (
                          <div
                            key={h.k}
                            className={`w-5 h-5 radius-control flex items-center justify-center text-micro font-bold ${
                              h.done
                                ? 'bg-emerald-subtle text-emerald border border-emerald-subtle'
                                : 'surface-z2 text-role-muted border-standard'
                            }`}
                            title={`${h.title}: ${h.done ? 'انجام شد' : 'انجام نشد'}`}
                          >
                            {h.done ? '✓' : '×'}
                          </div>
                        ))}

                        <span className="w-[1px] h-3.5 surface-z3 mx-0.5"></span>

                        <div
                          className={`w-6 h-5 radius-control flex items-center justify-center text-micro font-bold ${
                            l.specialMission
                              ? 'bg-amber-subtle text-amber border border-amber-subtle shadow-subtle'
                              : 'surface-z2 text-role-muted border-standard'
                          }`}
                          title={`ماموریت ویژه: ${l.specialMission ? 'انجام شد (کمال تعهد)' : 'انجام نشد'}`}
                        >
                          {l.specialMission ? <Check className="w-3 h-3 text-amber stroke-[2.5]" /> : '×'}
                        </div>
                      </div>
                    </div>

                    {/* Failure / Autopsy details (Strict Ghost Elements Cleanse) */}
                    {((l.failureReason && l.failureReason.trim() !== '') || (l.countermeasure && l.countermeasure.trim() !== '') || (l.autopsyNotes && l.autopsyNotes.trim() !== '')) && (
                      <div className="surface-z0 p-2 radius-component border-standard space-y-1 text-micro">
                        {l.failureReason && l.failureReason.trim() !== '' && (
                          <div className="text-debt">
                            <span className="font-bold text-role-secondary">ریشه شکست: </span>
                            <span>{l.failureReason.trim()}</span>
                            {l.failureTime && l.failureTime.trim() !== '' && (
                              <span className="text-role-muted mr-1">({toPersianDigits(l.failureTime.trim())})</span>
                            )}
                          </div>
                        )}
                        {((l.countermeasure && l.countermeasure.trim() !== '') || (l.autopsyNotes && l.autopsyNotes.trim() !== '')) && (
                          <div className="text-role-primary">
                            <span className="font-bold text-role-secondary">پادزهر: </span>
                            <span>{(l.countermeasure && l.countermeasure.trim() !== '') ? l.countermeasure.trim() : l.autopsyNotes?.trim()}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex items-center justify-start gap-1.5 pt-0.5 flex-wrap">
                      <button
                        onClick={() => onSelectDate(l.date)}
                        className="surface-z2 hover:surface-z3 text-role-secondary text-xs px-2.5 py-1 radius-control border-standard flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap transition"
                      >
                        <span>میدان نبرد</span>
                        <ChevronLeft className="w-3 h-3" />
                      </button>

                      {(computed.needsAutopsy || l.failureReason) && (
                        <button
                          onClick={() => onOpenAutopsy(l)}
                          className="btn-contract-secondary text-xs font-bold px-2.5 py-1 radius-control whitespace-nowrap"
                        >
                          کالبدشکافی
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* 1-Click Expand Button on Mobile (< md) */}
              {!showAllLogs && !search.trim() && statusFilter === 'all' && filteredLogs.length > 7 && (
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playCheck();
                    setShowAllLogs(true);
                  }}
                  className="w-full py-3.5 px-4 radius-card surface-z1 hover:surface-z2 border border-amber-subtle hover:border-amber text-amber font-bold text-xs flex items-center justify-center gap-2 shadow-subtle cursor-pointer active:scale-[0.98] transition"
                >
                  <span>نمایش کامل سوابق ({toPersianDigits(filteredLogs.length - 7)} روز دیگر)</span>
                  <ChevronDown className="w-4 h-4 text-amber" />
                </button>
              )}

              {showAllLogs && !search.trim() && statusFilter === 'all' && filteredLogs.length > 7 && (
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playCheck();
                    setShowAllLogs(false);
                  }}
                  className="w-full py-2.5 px-4 radius-card surface-z0 hover:surface-z1 border-standard text-role-secondary hover:text-role-primary font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
                >
                  <span>بستن و نمایش ۷ روز اخیر</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>

        {/* 2. Desktop Table View (>= md) */}
        <div className="hidden md:block space-y-2">
          <p className="px-1 text-micro text-role-secondary leading-relaxed text-right">
            برای دیدن ستون‌های علت، پادزهر و اقدام، جدول را افقی بکشید.
          </p>
          <div className="surface-z1 border-standard radius-modal shadow-subtle relative">
            <div
              className="overflow-x-auto overscroll-x-contain touch-pan-x"
              tabIndex={0}
              role="region"
              aria-label="جدول سوابق روزانه — قابل اسکرول افقی"
            >
            <table className="w-full min-w-[72rem] text-right text-xs">
              <thead className="surface-z0 border-b border-standard text-role-secondary font-semibold select-none">
                <tr>
                  <th className="p-3.5 whitespace-nowrap min-w-[110px] text-center">تاریخ روز</th>
                  <th className="p-3.5 whitespace-nowrap min-w-[130px] text-center">۵ پایه تعهد</th>
                  <th className="p-3.5 whitespace-nowrap min-w-[90px] text-center">ماموریت ویژه</th>
                  <th className="p-3.5 whitespace-nowrap min-w-[80px] text-center">امتیاز</th>
                  <th className="p-3.5 whitespace-nowrap min-w-[130px] text-center">وضعیت روز</th>
                  <th className="p-3.5 min-w-[200px] text-right">علت و زمان شکست</th>
                  <th className="p-3.5 min-w-[200px] text-right">پادزهر و استراتژی فردا</th>
                  <th className="p-3.5 whitespace-nowrap min-w-[90px] text-center">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--color-border-subtle)] text-role-primary">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-role-muted">
                      هیچ رکوردی مطابق جستجو و فیلتر جاری یافت نشد.
                    </td>
                  </tr>
                ) : (
                  (showAllLogs || search.trim() !== '' || statusFilter !== 'all' ? filteredLogs : filteredLogs.slice(0, 14)).map(l => {
                    const computed = computeDailyProperties(l, logs, logicalToday);
                    const isToday = l.date === logicalToday;

                    return (
                      <tr key={l.id} className={`hover:surface-z2 transition ${isToday ? 'bg-rose-subtle hover:bg-rose-subtle' : ''}`}>
                        <td className="p-3.5 font-mono whitespace-nowrap align-middle text-center">
                          <button
                            onClick={() => onSelectDate(l.date)}
                            className="hover:text-amber font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer text-role-primary mx-auto"
                          >
                            <Calendar className="w-3.5 h-3.5 text-role-muted shrink-0" />
                            <span>{formatPersianDate(l.date, { short: true })}</span>
                            {isToday && (
                              <span className="text-micro bg-rose-subtle text-rose px-1.5 py-0.5 radius-badge font-sans">
                                امروز
                              </span>
                            )}
                          </button>
                        </td>

                        {/* 5 Habits Badges */}
                        <td className="p-3.5 whitespace-nowrap align-middle text-center">
                          <div className="flex items-center justify-center gap-1">
                            {[
                              { k: 'wakeUp', title: 'تنظیم خواب', done: l.wakeUp },
                              { k: 'workout', title: 'ورزش روزانه', done: l.workout },
                              { k: 'study', title: 'مطالعه', done: l.study },
                              { k: 'journal', title: 'ژورنال', done: l.journal },
                              { k: 'hardTask', title: 'عادت پنجم', done: l.hardTask }
                            ].map(h => (
                              <span
                                key={h.k}
                                title={`${h.title}: ${h.done ? 'انجام شد' : 'انجام نشد'}`}
                                className={`w-5 h-5 radius-control flex items-center justify-center text-micro font-bold ${
                                  h.done 
                                    ? 'bg-emerald-subtle text-emerald border border-emerald-subtle' 
                                    : 'surface-z2 text-role-muted border-standard'
                                }`}
                              >
                                {h.done ? '✓' : '×'}
                              </span>
                            ))}
                          </div>
                        </td>

                        {/* Special Mission */}
                        <td className="p-3.5 whitespace-nowrap align-middle text-center">
                          {l.specialMission ? (
                            <span 
                              title="ماموریت ویژه: انجام شد (کمال تعهد)"
                              className="w-5 h-5 radius-control bg-amber-subtle text-amber border border-amber-subtle inline-flex items-center justify-center font-bold text-micro shadow-subtle mx-auto"
                            >
                              ✓
                            </span>
                          ) : (
                            <span 
                              title="ماموریت ویژه: انجام نشد"
                              className="w-5 h-5 radius-control surface-z2 text-role-muted border-standard inline-flex items-center justify-center text-micro font-bold mx-auto"
                            >
                              ×
                            </span>
                          )}
                        </td>

                        {/* Score Column */}
                        <td className={`p-3.5 whitespace-nowrap font-mono align-middle text-center ${
                          computed.score === 10
                            ? 'text-amber font-black'
                            : computed.isStandard
                            ? 'text-emerald font-bold'
                            : 'text-role-secondary font-medium'
                        }`}>
                          {toPersianDigits(computed.score)} / ۱۰
                        </td>

                        {/* Status Badge */}
                        <td className="p-3.5 whitespace-nowrap align-middle text-center">
                          <div className="flex items-center justify-center">
                            <span className={`w-28 h-7 justify-center px-2 py-0.5 radius-control text-micro font-bold border inline-flex items-center gap-1.5 shadow-subtle text-center select-none pointer-events-none cursor-default ${
                              computed.statusType === 'standard'
                                ? 'bg-emerald-subtle border-emerald-subtle text-emerald'
                                : computed.statusType === 'burned_resolved'
                                ? 'surface-z2 border-standard text-role-secondary'
                                : 'bg-debt-subtle border-debt-subtle text-debt animate-pulse'
                            }`}>
                              {computed.statusType === 'standard' && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {computed.statusType === 'burned_resolved' && <FileBadge className="w-3.5 h-3.5 text-role-muted" />}
                              {computed.statusType === 'burned_unresolved' && <AlertTriangle className="w-3.5 h-3.5" />}
                              <span>
                                {computed.statusType === 'standard' && 'تعهد کامل'}
                                {computed.statusType === 'burned_resolved' && 'حل‌شده'}
                                {computed.statusType === 'burned_unresolved' && 'بدهی باز'}
                              </span>
                            </span>
                          </div>
                        </td>

                        {/* Failure Reason and Time */}
                        <td className="p-3.5 text-xs text-role-secondary align-middle text-right max-w-[240px]">
                          {l.failureReason && l.failureReason.trim() !== '' ? (
                            <div className="space-y-1.5">
                              <p className="font-semibold text-role-primary leading-snug break-words">
                                {l.failureReason.trim()}
                              </p>
                              {l.failureTime && l.failureTime.trim() !== '' && (
                                <div className="inline-flex items-center gap-1 text-micro surface-z2 px-2 py-0.5 radius-badge border-standard text-role-muted font-mono">
                                  <Clock className="w-3 h-3 text-role-muted" />
                                  <span>زمان: {toPersianDigits(l.failureTime.trim())}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-role-muted block text-right select-none">—</span>
                          )}
                        </td>

                        {/* Countermeasure / Strategy */}
                        <td className="p-3.5 text-xs text-role-secondary align-middle text-right max-w-[240px]">
                          {(l.countermeasure && l.countermeasure.trim() !== '') || (l.autopsyNotes && l.autopsyNotes.trim() !== '') ? (
                            <p className="leading-snug text-role-secondary break-words line-clamp-3 hover:line-clamp-none transition-[max-height] duration-[var(--duration-normal)]">
                              {(l.countermeasure && l.countermeasure.trim() !== '') ? l.countermeasure.trim() : l.autopsyNotes?.trim()}
                            </p>
                          ) : (
                            <span className="text-role-muted block text-right select-none">—</span>
                          )}
                        </td>

                        {/* Action Button */}
                        <td className="p-3.5 whitespace-nowrap text-center align-middle">
                          <button
                            onClick={() => onOpenAutopsy(l)}
                            className="btn-contract-secondary text-xs font-bold px-2.5 py-1 radius-control whitespace-nowrap"
                          >
                            کالبدشکافی
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>

            {/* 1-Click Expand Button on Desktop (>= md) */}
            {!showAllLogs && !search.trim() && statusFilter === 'all' && filteredLogs.length > 14 && (
              <div className="p-3 surface-z0 border-t border-standard text-center">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playCheck();
                    setShowAllLogs(true);
                  }}
                  className="py-2 px-4 radius-component surface-z1 hover:surface-z2 border border-amber-subtle text-amber font-bold text-xs inline-flex items-center gap-2 cursor-pointer active:scale-[0.98] transition-colors focus-ring-tactical"
                >
                  <span>نمایش کامل همه سوابق جدول ({toPersianDigits(filteredLogs.length)} روز)</span>
                  <ChevronDown className="w-3.5 h-3.5 text-amber" />
                </button>
              </div>
            )}

            {showAllLogs && !search.trim() && statusFilter === 'all' && filteredLogs.length > 14 && (
              <div className="p-2.5 surface-z0 border-t border-standard text-center">
                <button
                  type="button"
                  onClick={() => {
                    soundFX.playCheck();
                    setShowAllLogs(false);
                  }}
                  className="py-1.5 px-3 radius-component surface-z1 hover:surface-z2 border-standard text-role-secondary text-xs inline-flex items-center gap-1 cursor-pointer active:scale-[0.98] transition-colors focus-ring-tactical"
                >
                  <span>محدود کردن به ۱۴ روز اخیر</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
