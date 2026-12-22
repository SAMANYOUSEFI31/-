/**
 * SQL forms of domain rules whose one source is TypeScript. They exist only so PostgreSQL can
 * aggregate instead of sending whole tables to a serverless function. Every fragment names its
 * source, and tests/server/admin-postgres.test.ts compares both on the same rows.
 *
 * All fragments are constants: user input only ever travels as a bind parameter.
 */
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';
import { PASS_PAUSE_MAX_DAYS } from '../../shared/offer/entitlement.js';
import { SAMPLE_CYCLE_ID, SAMPLE_CYCLE_ID_PREFIX } from '../../shared/engine/sampleData.js';

/** Days after a free season or a pass ends in which a purchase still counts (offer KPIs). */
export const PASS_FOLLOWUP_DAYS = 14;

/** Bind parameter holding an ISO string (or null) → UTC `timestamp`, the type Prisma stores. */
export const utcParam = (n: number) => `($${n}::text::timestamptz at time zone 'UTC')`;

/** UTC `timestamp` column → wall clock in Asia/Tehran. */
export const tehranLocal = (col: string) => `((${col} at time zone 'UTC') at time zone 'Asia/Tehran')`;

export const tehranDay = (col: string) => `to_char(${tehranLocal(col)}, 'YYYY-MM-DD')`;

/** logicalDateOfWrite (analyticsKpis.ts): before the cutoff hour a write belongs to the day before. */
export const logicalDay = (col: string) =>
  `to_char(${tehranLocal(col)} - interval '${DEFAULT_NIGHT_OWL_CUTOFF_HOUR} hours', 'YYYY-MM-DD')`;

/**
 * addDaysToDate for a YYYY-MM-DD text column. Interval arithmetic instead of a `::date` cast, so
 * one malformed row gives null or a normalized day and never fails the whole admin report.
 */
export const addDays = (col: string, days: number) =>
  `case when ${col} ~ '^\\d{4}-\\d{2}-\\d{2}$' then to_char(timestamp '2000-01-01' + make_interval(` +
  `years => substr(${col}, 1, 4)::int - 2000, months => substr(${col}, 6, 2)::int - 1, ` +
  `days => substr(${col}, 9, 2)::int - 1 + ${days}), 'YYYY-MM-DD') end`;

/** countDonePillars (shared/engine/bushidoCalculations.ts). */
export const pillarTicks = (l: string) =>
  `(${l}."wakeUp"::int + ${l}."workout"::int + ${l}."study"::int + ${l}."journal"::int)`;

/** isFactlessLog (shared/engine/bushidoCalculations.ts): the row reports nothing about the day. */
export const factless = (l: string) =>
  `(${pillarTicks(l)} = 0 and concat(${['notes', 'failureReason', 'failureTime', 'countermeasure', 'autopsyNotes', 'aiFeedback']
    .map((c) => `${l}."${c}"`)
    .join(', ')}) !~ '\\S')`;

/** effectivePassEndMs (shared/offer/entitlement.ts); `now` is a UTC timestamp expression. */
export const effectivePassEnd = (u: string, now: string) =>
  `(${u}."passExpiresAt" + case when ${u}."passPausedAt" is null then interval '0' else ` +
  `greatest(interval '0', least(${now}, ${u}."passPausedAt" + interval '${PASS_PAUSE_MAX_DAYS} days') - ${u}."passPausedAt") end)`;

/** A pass the user can use now (active or paused). False, never null, without a pass. */
export const holdsPass = (u: string, now: string) => `coalesce(${effectivePassEnd(u, now)} > ${now}, false)`;

/** !isReservedSampleCycleId (shared/engine/sampleData.ts). */
export const realCycle = (c: string) =>
  `(${c}."id" <> '${SAMPLE_CYCLE_ID}' and not starts_with(${c}."id", '${SAMPLE_CYCLE_ID_PREFIX}'))`;
