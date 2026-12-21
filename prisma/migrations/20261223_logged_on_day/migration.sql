-- Gemini audit item 6: the device's logical day of a row's first write (clientLogicalToday).
-- Analytics uses it to tell an on-time offline tick that synced later from a real backfill.
-- Additive and nullable: older rows stay null and keep the previous createdAt rule.

ALTER TABLE "DailyLog" ADD COLUMN "loggedOnDay" TEXT;
ALTER TABLE "GoalCheckin" ADD COLUMN "loggedOnDay" TEXT;
