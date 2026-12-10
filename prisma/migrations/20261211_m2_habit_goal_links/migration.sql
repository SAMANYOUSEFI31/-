-- M2 / ADR-024 (option A): a habit becomes independent and links to many goals,
-- plus a read-only link from a goal to a home pillar. Additive and idempotent.
--
-- Data safety:
--   * No row of GoalHabit / GoalCheckin / Goal / DailyLog is deleted or rewritten.
--   * Every pre-M2 habit gets exactly one link to its origin goal (ON CONFLICT DO NOTHING
--     makes a re-run a no-op; the unique (goalId, goalHabitId) forbids duplicates).
--   * countFrom = goal.startDate keeps every existing goal summary identical
--     (tests/engine/m2-habit-goal-links.test.ts «legacy data equivalence»).
--   * Goal end/archive is NOT copied into unlinkedAt: «active link» is derived from
--     Goal.status (one source of truth), so nothing needs back-filling for ended goals.
--   * GoalHabit.goalId becomes nullable + ON DELETE SET NULL: removing a goal can no longer
--     cascade-delete a habit that another goal shares. The column is deprecated (read only).

-- 1) GoalHabit.goalId: nullable, SetNull instead of Cascade
ALTER TABLE "GoalHabit" ALTER COLUMN "goalId" DROP NOT NULL;
ALTER TABLE "GoalHabit" DROP CONSTRAINT IF EXISTS "GoalHabit_goalId_fkey";
ALTER TABLE "GoalHabit" ADD CONSTRAINT "GoalHabit_goalId_fkey"
  FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 2) GoalHabitLink
CREATE TABLE IF NOT EXISTS "GoalHabitLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "goalHabitId" TEXT NOT NULL,
    "countFrom" TEXT NOT NULL,
    "unlinkedAt" TIMESTAMP(3),
    "unlinkedOn" TEXT,
    "pastPeriods" JSONB NOT NULL DEFAULT '[]',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoalHabitLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "GoalHabitLink_userId_idx" ON "GoalHabitLink"("userId");
CREATE INDEX IF NOT EXISTS "GoalHabitLink_goalHabitId_idx" ON "GoalHabitLink"("goalHabitId");
CREATE UNIQUE INDEX IF NOT EXISTS "GoalHabitLink_goalId_goalHabitId_key" ON "GoalHabitLink"("goalId", "goalHabitId");

DO $$ BEGIN
  ALTER TABLE "GoalHabitLink" ADD CONSTRAINT "GoalHabitLink_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "GoalHabitLink" ADD CONSTRAINT "GoalHabitLink_goalId_fkey"
    FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "GoalHabitLink" ADD CONSTRAINT "GoalHabitLink_goalHabitId_fkey"
    FOREIGN KEY ("goalHabitId") REFERENCES "GoalHabit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3) GoalPillarLink (read-only link to a home pillar)
CREATE TABLE IF NOT EXISTS "GoalPillarLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "pillarKey" TEXT NOT NULL,
    "countFrom" TEXT NOT NULL,
    "unlinkedAt" TIMESTAMP(3),
    "unlinkedOn" TEXT,
    "pastPeriods" JSONB NOT NULL DEFAULT '[]',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoalPillarLink_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "GoalPillarLink_userId_idx" ON "GoalPillarLink"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "GoalPillarLink_goalId_pillarKey_key" ON "GoalPillarLink"("goalId", "pillarKey");

DO $$ BEGIN
  ALTER TABLE "GoalPillarLink" ADD CONSTRAINT "GoalPillarLink_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "GoalPillarLink" ADD CONSTRAINT "GoalPillarLink_goalId_fkey"
    FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 4) Back-fill: one link per pre-M2 habit, same user as the goal (never cross-user).
INSERT INTO "GoalHabitLink" (
  "id", "userId", "goalId", "goalHabitId", "countFrom",
  "unlinkedAt", "unlinkedOn", "pastPeriods", "revision", "createdAt", "updatedAt"
)
SELECT
  'ghlink_' || h."id", h."userId", h."goalId", h."id", g."startDate",
  NULL, NULL, '[]'::jsonb, 1, h."createdAt", CURRENT_TIMESTAMP
FROM "GoalHabit" h
JOIN "Goal" g ON g."id" = h."goalId" AND g."userId" = h."userId"
WHERE h."goalId" IS NOT NULL
ON CONFLICT ("goalId", "goalHabitId") DO NOTHING;
