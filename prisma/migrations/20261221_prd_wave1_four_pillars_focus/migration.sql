-- PRD wave 1 (ADR-038): four fixed home pillars, «مأموریت امروز», 03:00 day cutoff.
-- No real users yet (owner, 2026-12-20): the fifth pillar, the special mission and the
-- custom fifth-habit labels are dropped outright, not kept as deprecated columns.

ALTER TABLE "DailyLog" DROP COLUMN "hardTask";
ALTER TABLE "DailyLog" DROP COLUMN "specialMission";
ALTER TABLE "DailyLog" ADD COLUMN "focusGoalHabitId" TEXT;

ALTER TABLE "Cycle" DROP COLUMN "customHabitBankId";
ALTER TABLE "Cycle" DROP COLUMN "customHabitTitle";
ALTER TABLE "Cycle" DROP COLUMN "customHabitSubtitle";

-- A goal can no longer link the removed fifth pillar.
DELETE FROM "GoalPillarLink" WHERE "pillarKey" = 'hardTask';

-- Cutoff: default 03:00, allowed 0..4. A value outside the range returns to the default.
ALTER TABLE "User" ALTER COLUMN "nightOwlCutoffHour" SET DEFAULT 3;
UPDATE "User" SET "nightOwlCutoffHour" = 3 WHERE "nightOwlCutoffHour" < 0 OR "nightOwlCutoffHour" > 4;
