/**
 * Admin KPIs on PostgreSQL: the database aggregates, the function receives only counters.
 * (Before 2026-12-22 every table was read into memory: 90 days of 10k users took 54 s and 2.2 GB.)
 * Rules and names mirror collectKpiCounters in analyticsKpis.ts; the parity test keeps them equal.
 */
import type { PrismaClient } from '@prisma/client';
import type { KpiCounters } from './analyticsKpis.js';
import {
  MONTH_TWO_FIRST_DAYS,
  PASS_FOLLOWUP_DAYS,
  addDays,
  factless,
  logicalDay,
  pillarTicks,
  realCycle,
  tehranDay,
  tehranLocal,
  utcParam,
} from './sqlFragments.js';

const inWindow = (col: string) => `($1::text is null or ${col} >= ${utcParam(1)})`;

const tickKind = (r: string) => {
  const saw = `${logicalDay(`${r}."createdAt"`)} = ${r}."date"`;
  return (
    `case when not (case when coalesce(${r}."loggedOnDay", '') <> '' then ${r}."loggedOnDay" = ${r}."date" else ${saw} end) then 'backfilled' ` +
    `when ${saw} then 'live' else 'offline' end`
  );
};

const ACTIVATION = `
  with u as (select "id", "createdAt" as c from "User" where ${inWindow('"createdAt"')}),
  ticks as (
    select u."id", min(l."createdAt") as first,
      coalesce(sum(${pillarTicks('l')}) filter (where l."createdAt" >= u.c and l."createdAt" < u.c + interval '7 days'), 0) as n7
    from u join "DailyLog" l on l."userId" = u."id"
    where ${pillarTicks('l')} > 0 and ${inWindow('l."createdAt"')} group by 1
    union all
    select u."id", min(k."createdAt"),
      count(*) filter (where k."createdAt" >= u.c and k."createdAt" < u.c + interval '7 days')
    from u join "GoalCheckin" k on k."userId" = u."id"
    where k."state" = 'done' and ${inWindow('k."createdAt"')} group by 1
  ),
  per_user as (
    select u."id", extract(epoch from min(t.first) - u.c)::float8 / 3600 as hours, coalesce(sum(t.n7), 0)::float8 as n7
    from u left join ticks t on t."id" = u."id" group by u."id", u.c
  )
  select count(*) filter (where hours >= 0)::int as "firstN",
    percentile_cont(0.5) within group (order by hours) filter (where hours >= 0) as "firstMedian",
    count(*)::int as "sevenN",
    percentile_cont(0.5) within group (order by n7) as "sevenMedian"
  from per_user`;

const TICKS = `
  select 'home' as side, ${tickKind('l')} as kind,
    extract(hour from ${tehranLocal('l."createdAt"')})::int as hour, sum(${pillarTicks('l')})::int as n
  from "DailyLog" l where ${pillarTicks('l')} > 0 and ${inWindow('l."createdAt"')} group by 1, 2, 3
  union all
  select 'goal', ${tickKind('k')}, extract(hour from ${tehranLocal('k."createdAt"')})::int, count(*)::int
  from "GoalCheckin" k where k."state" = 'done' and ${inWindow('k."createdAt"')} group by 1, 2, 3`;

/** $2 = first day that is not matured yet (today in Tehran − 2). Joins, not IN: no quadratic plan. */
const RETURNS = `
  with ticks as (
    select "userId", "date" from "DailyLog" l where ${pillarTicks('l')} > 0 and ${inWindow('l."createdAt"')}
    union
    select "userId", "date" from "GoalCheckin" k where k."state" = 'done' and ${inWindow('k."createdAt"')}
  ),
  misses as (
    select "userId", "date" from "DailyLog" l
    where ${pillarTicks('l')} = 0 and not ${factless('l')} and l."date" < $2::text and ${inWindow('l."createdAt"')}
    union all
    select "userId", "date" from "GoalCheckin" k
    where k."state" = 'missed' and k."date" < $2::text and ${inWindow('k."createdAt"')}
  )
  select count(*)::int as n, count(*) filter (where a."date" is not null or b."date" is not null)::int as returned
  from misses m
  left join ticks a on a."userId" = m."userId" and a."date" = ${addDays('m."date"', 1)}
  left join ticks b on b."userId" = m."userId" and b."date" = ${addDays('m."date"', 2)}`;

const GOALS = `
  with g as (
    select "id", "userId", "parentId" from "Goal" where "status" <> 'archived' and ${inWindow('"createdAt"')}
  ),
  per_goal as (
    select g."id", count(h."id")::float8 as n from g
    left join "GoalHabitLink" l on l."goalId" = g."id" and l."unlinkedAt" is null
    left join "GoalHabit" h on h."id" = l."goalHabitId" and h."archivedAt" is null
    group by 1
  )
  select (select count(*) from g)::int as goals,
    (select count(distinct "userId") from g)::int as owners,
    (select count(*) from g where coalesce("parentId", '') <> '')::int as "withParent",
    (select percentile_cont(0.5) within group (order by n) from per_goal) as "habitsMedian"`;

const HABITS = `
  select count(*) filter (where coalesce("bankItemId", '') <> '')::int as bank,
    count(*) filter (where coalesce("bankItemId", '') = '')::int as custom
  from "GoalHabit" where "archivedAt" is null and ${inWindow('"createdAt"')}`;

const DIMENSIONS = `
  select btrim(d) as key, count(*)::int as count from (
    select "dimension" as d from "Goal" where "status" <> 'archived' and ${inWindow('"createdAt"')}
    union all
    select "dimension" from "GoalHabit" where "archivedAt" is null and ${inWindow('"createdAt"')}
  ) x where btrim(coalesce(d, '')) <> '' group by 1`;

const REVIEWS = `
  select "scope" as key, count(*)::int as count from "Review" where ${inWindow('"createdAt"')} group by 1`;

const EVENTS = `
  select "name", coalesce(case when "name" = 'review_shown' then "props"->>'scope' else "props"->>'resolution' end, '') as key,
    count(*)::int as count
  from "ProductEvent" where "name" in ('review_shown', 'unlogged_resolved')
    and (${inWindow('"serverTs"')} or ${inWindow('"clientTs"')})
  group by 1, 2`;

/** $2 = now (ISO), $3 = today in Tehran, $4 = first Tehran day of the window or null. */
const PASS = `
  with bought as (
    select s."userId", s."createdAt", s."expiresAt",
      lead(s."createdAt") over (partition by s."userId" order by s."createdAt", s."id") as next_at
    from "Subscription" s where s."status" = 'SUCCESS' and s."userId" is not null
  ),
  free as (
    select u."id", u."freeSeasonEndsOn" as free_end, ${addDays('u."freeSeasonEndsOn"', PASS_FOLLOWUP_DAYS)} as due from "User" u where u."freeSeasonEndsOn" is not null
  ),
  free_cohort as (
    select f."id", f.free_end, exists (
      select 1 from bought b where b."userId" = f."id" and ${tehranDay('b."createdAt"')} <= f.due
    ) as converted, exists (
      select 1 from "Cycle" c where c."userId" = f."id" and ${realCycle('c')} and c."passMonths" > 0
        and c."startDate" <= f.free_end and c."endDate" > f.free_end
    ) as opened
    from free f where f.due < $3::text and ($4::text is null or f.due >= $4::text)
  ),
  ends as (
    select b.next_at, interval '${PASS_FOLLOWUP_DAYS} days' +
      case when b.next_at is null then greatest(b."expiresAt", u."passExpiresAt") else b."expiresAt" end as due
    from bought b join "User" u on u."id" = b."userId" 
    where (b.next_at is not null and b."expiresAt" is not null)
      or (b.next_at is null and u."passMonthsLeft" = 0 and coalesce(b."expiresAt", u."passExpiresAt") is not null)
  ),
  renew_cohort as (select next_at is not null and next_at <= due as renewed from ends where due < ${utcParam(2)} and ${inWindow('due')}),
  month_two as (
    select o."id" from free_cohort o where o.opened and (
      exists (select 1 from "DailyLog" l where l."userId" = o."id" and not ${factless('l')}
        and l."date" > o.free_end and l."date" <= ${addDays('o.free_end', MONTH_TWO_FIRST_DAYS)})
      or exists (select 1 from "GoalCheckin" k where k."userId" = o."id" and k."state" in ('done', 'missed')
        and k."date" > o.free_end and k."date" <= ${addDays('o.free_end', MONTH_TWO_FIRST_DAYS)})
    )
  )
  select (select count(*) from free_cohort)::int as "convertN",
    (select count(*) from free_cohort where converted)::int as converted,
    (select count(*) from renew_cohort)::int as "renewN",
    (select count(*) from renew_cohort where renewed)::int as renewed,
    (select count(*) from free_cohort where opened)::int as "monthTwo",
    (select count(*) from month_two)::int as "monthTwoLogged"`;

export interface KpiSqlParams {
  cutoffIso: string | null;
  nowIso: string;
  todayTehran: string;
  maturedBefore: string;
  cutoffDay: string | null;
}

export async function collectKpiCountersSql(prisma: PrismaClient, p: KpiSqlParams): Promise<KpiCounters> {
  const rows = <T>(sql: string, ...rest: unknown[]) => prisma.$queryRawUnsafe<T[]>(sql, p.cutoffIso, ...rest);
  type Counted = { key: string; count: number };

  const [[act], ticks, [ret], [goals], [habits], dimensions, reviews, events, [pass]] = await Promise.all([
    rows<{ firstN: number; firstMedian: number | null; sevenN: number; sevenMedian: number | null }>(ACTIVATION),
    rows<{ side: 'home' | 'goal'; kind: 'live' | 'offline' | 'backfilled'; hour: number; n: number }>(TICKS),
    rows<{ n: number; returned: number }>(RETURNS, p.maturedBefore),
    rows<{ goals: number; owners: number; withParent: number; habitsMedian: number | null }>(GOALS),
    rows<{ bank: number; custom: number }>(HABITS),
    rows<Counted>(DIMENSIONS),
    rows<Counted>(REVIEWS),
    rows<Counted & { name: string }>(EVENTS),
    rows<KpiCounters['pass']>(PASS, p.nowIso, p.todayTehran, p.cutoffDay),
  ]);

  const count = (list: Counted[], key: string) => list.find((r) => r.key === key)?.count ?? 0;
  const shown = events.filter((e) => e.name === 'review_shown');
  const resolved = events.filter((e) => e.name === 'unlogged_resolved');
  const edited = count(resolved, 'edited');
  const absent = count(resolved, 'absent');
  const later = count(resolved, 'later');

  return {
    firstTick: { n: act.firstN, median: act.firstMedian },
    firstSevenDays: { n: act.sevenN, median: act.sevenMedian },
    misses: ret,
    reviews: {
      weekly: { shown: count(shown, 'weekly'), decided: count(reviews, 'weekly') },
      monthly: { shown: count(shown, 'monthly'), decided: count(reviews, 'monthly') },
      goal_end: { shown: count(shown, 'goal_end'), decided: count(reviews, 'goal_end') },
    },
    goals: { n: goals.goals, owners: goals.owners, withParent: goals.withParent, habitsMedian: goals.habitsMedian },
    habits,
    unlogged: { edited, absent, later, other: resolved.reduce((a, r) => a + r.count, 0) - edited - absent - later },
    dimensions,
    ticks,
    pass,
  };
}
