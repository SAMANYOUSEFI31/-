-- Wave 5.3 / ADR-024: a habit reaches its goals only through GoalHabitLink.
-- GoalHabit.goalId (pre-M2 origin goal) is dropped.
--
-- Data safety:
--   * Any origin pair that still has no link is linked first (same user only, countFrom =
--     goal.startDate, exactly as M2 did), so no habit loses a goal and no summary changes.
--   * No GoalHabit / GoalCheckin / Goal / DailyLog row is deleted or rewritten.
--   * Idempotent: ON CONFLICT DO NOTHING and IF EXISTS guards make a re-run a no-op.

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'GoalHabit' AND column_name = 'goalId'
  ) THEN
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
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

DROP INDEX IF EXISTS "GoalHabit_userId_goalId_idx";
ALTER TABLE "GoalHabit" DROP CONSTRAINT IF EXISTS "GoalHabit_goalId_fkey";
ALTER TABLE "GoalHabit" DROP COLUMN IF EXISTS "goalId";
CREATE INDEX IF NOT EXISTS "GoalHabit_userId_idx" ON "GoalHabit"("userId");
