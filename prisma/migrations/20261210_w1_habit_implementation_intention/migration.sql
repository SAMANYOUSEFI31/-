-- W1: optional implementation-intention slots on GoalHabit (clean additive schema).
-- Product formula (not workbook paraphrase): اگر [محرک] آنگاه [اقدام]؛ و اگر [مانع] آنگاه [جایگزین]
-- No scoring-engine change; Battlefield / daily tick surfaces must not render these fields.
-- App has no production users yet — no legacy data shims.

ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionCue" TEXT;
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionAction" TEXT;
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionObstacle" TEXT;
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionFallback" TEXT;
