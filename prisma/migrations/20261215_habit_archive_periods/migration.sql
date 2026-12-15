-- Habit archive keeps its history (owner wave 2026-12-15, item 1): additive, defaults to [].
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "archivedPeriods" JSONB NOT NULL DEFAULT '[]';
