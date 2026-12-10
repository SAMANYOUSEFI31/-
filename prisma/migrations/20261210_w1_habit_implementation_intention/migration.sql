-- W1: optional implementation-intention slots on GoalHabit (additive, nullable).
-- Formula (product copy, not workbook paraphrase): اگر [محرک] آنگاه [اقدام]؛ و اگر [مانع] آنگاه [جایگزین]
-- No scoring-engine change; Battlefield / daily tick surfaces must not render these fields.

ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionCue" TEXT;
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionAction" TEXT;
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionObstacle" TEXT;
ALTER TABLE "GoalHabit" ADD COLUMN IF NOT EXISTS "intentionFallback" TEXT;
