/**
 * Product feature flags for pivot-ready rollout (S1+).
 *
 * Server resolves flags from env in production/staging; defaults ON in development/test.
 * Later-stage surfaces (goals, hierarchy, bank, weekly review, 30-day cycles) default OFF
 * in production until their stage ships — override with FEATURE_FLAG_* = true.
 *
 * Client should prefer flags from GET /api/auth/me (or /api/me); local defaults are only
 * for boot before /me returns.
 *
 * source: working default (prompt §7.2 / Saman confirmed #7)
 */

export const FEATURE_FLAG_KEYS = [
  'goals',
  'goalHierarchy',
  'habitBank',
  'weeklyReview',
  'cycleLength30',
  'analyticsEvents',
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

export type FeatureFlags = Record<FeatureFlagKey, boolean>;

/** Env var names (server). Only exact "true" enables when reading overrides. */
export const FEATURE_FLAG_ENV_KEYS: Record<FeatureFlagKey, string> = {
  goals: 'FEATURE_FLAG_GOALS',
  goalHierarchy: 'FEATURE_FLAG_GOAL_HIERARCHY',
  habitBank: 'FEATURE_FLAG_HABIT_BANK',
  weeklyReview: 'FEATURE_FLAG_WEEKLY_REVIEW',
  cycleLength30: 'FEATURE_FLAG_CYCLE_LENGTH_30',
  analyticsEvents: 'FEATURE_FLAG_ANALYTICS_EVENTS',
};

/**
 * Flags that must stay OFF in production until a later stage lands,
 * unless explicitly enabled via env.
 * S2 ships weeklyReview + cycleLength30 ON by default.
 * S4 ships goals + goalHierarchy + habitBank ON by default.
 */
export const PRODUCTION_DEFAULT_OFF_FLAGS: readonly FeatureFlagKey[] = [] as const;

function parseStrictBoolean(val?: string | null): boolean {
  if (!val || typeof val !== 'string') return false;
  return val.trim().toLowerCase() === 'true';
}

function isProdLikeAppEnv(appEnv: string | undefined): boolean {
  const clean = (appEnv || '').trim().toLowerCase();
  return clean === 'production' || clean === 'staging';
}

/**
 * Resolve feature flags from an env bag.
 * - development / test / unset APP_ENV: all ON by default; env can force OFF with "false"
 * - production / staging: later-stage flags OFF; analyticsEvents ON; env "true"/"false" overrides
 */
export function resolveFeatureFlags(
  env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}
): FeatureFlags {
  const prodLike = isProdLikeAppEnv(env.APP_ENV) || (env.NODE_ENV || '').trim().toLowerCase() === 'production';

  const flags = {} as FeatureFlags;
  for (const key of FEATURE_FLAG_KEYS) {
    const envKey = FEATURE_FLAG_ENV_KEYS[key];
    const raw = env[envKey];

    if (raw !== undefined && String(raw).trim() !== '') {
      flags[key] = parseStrictBoolean(raw);
      continue;
    }

    if (prodLike) {
      flags[key] = !PRODUCTION_DEFAULT_OFF_FLAGS.includes(key);
    } else {
      flags[key] = true;
    }
  }

  return flags;
}

/** Client boot defaults before /me — mirrors non-production (all ON). */
export function getClientBootFeatureFlags(): FeatureFlags {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.PROD === true) {
      // Production client before /me: match server production defaults
      return resolveFeatureFlags({ APP_ENV: 'production', NODE_ENV: 'production' });
    }
  } catch {
    // ignore
  }
  return resolveFeatureFlags({ APP_ENV: 'development', NODE_ENV: 'development' });
}

export function isFeatureEnabled(
  flags: FeatureFlags | null | undefined,
  key: FeatureFlagKey
): boolean {
  if (!flags) return false;
  return Boolean(flags[key]);
}
