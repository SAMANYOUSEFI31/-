-- M3 Early end of a cycle (ADR-023 §4, ADR-025): additive, nullable.
ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "plannedEndDate" TEXT;
ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "endedEarlyAt" TIMESTAMP(3);
