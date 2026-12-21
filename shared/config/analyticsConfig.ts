/**
 * Tunable analytics / event-pipeline constants.
 * source: working default (prompt D6 / §7.1)
 */

export const ANALYTICS_CONFIG = {
  /** Max events accepted in one POST /api/events/batch. */
  maxBatchSize: 50,
  /** Client local buffer cap; drop-oldest when exceeded. */
  maxBufferSize: 500,
  /** Max length for a short string prop value (no free text). */
  maxPropStringLength: 64,
  /** Flush interval for the client emitter (ms). */
  flushIntervalMs: 15_000,
  /** Allowed event name prefixes (derive-before-log taxonomy). */
  allowedNamePrefixes: [
    'app_',
    'review_',
    'unlogged_',
    'return_',
    'goal_',
    'bank_',
    /** Season story card saved/shared (الف۳); props: via only. */
    'season_',
  ] as const,
  /** Event name regex: snake_case with at least one underscore. */
  nameRegex: /^[a-z]+(_[a-z0-9]+)+$/,
} as const;

/** daysSinceLastBucket buckets for app_opened — ids only, never raw dates. */
export const DAYS_SINCE_LAST_BUCKETS = [
  '0',
  '1',
  '2_3',
  '4_7',
  '8_14',
  '15_30',
  '31_plus',
  'unknown',
] as const;

export type DaysSinceLastBucket = (typeof DAYS_SINCE_LAST_BUCKETS)[number];

export function bucketDaysSinceLast(days: number | null | undefined): DaysSinceLastBucket {
  if (days === null || days === undefined || !Number.isFinite(days) || days < 0) {
    return 'unknown';
  }
  if (days === 0) return '0';
  if (days === 1) return '1';
  if (days <= 3) return '2_3';
  if (days <= 7) return '4_7';
  if (days <= 14) return '8_14';
  if (days <= 30) return '15_30';
  return '31_plus';
}
