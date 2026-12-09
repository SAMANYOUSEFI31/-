-- Custom personal habit labels for a cycle (maps to hardTask foundation slot in UI).
-- Nullable for backward compatibility with existing cycles.
ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "customHabitTitle" TEXT;
ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "customHabitSubtitle" TEXT;
