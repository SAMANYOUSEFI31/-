-- S2 Close the loop on Home: Cycle lengthDays/meaningSource + Review table (additive).

ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "lengthDays" INTEGER NOT NULL DEFAULT 90;
ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "meaningSource" TEXT NOT NULL DEFAULT 'user';
ALTER TABLE "Cycle" ADD COLUMN IF NOT EXISTS "customHabitBankId" TEXT;

-- Migrate known hidden default meanings → legacy_default (text untouched).
UPDATE "Cycle"
SET "meaningSource" = 'legacy_default'
WHERE "targetTheme" IN (
  'انضباط پایدار و تمرکز روی یک هدف واقعی',
  'تسلط بر سحرخیزی و دیسیپلین آهنین',
  'تسلط بر سحرخیزی، ۱۰۰ ساعت کار عمیق و ثبات در ورزش روزانه'
);

CREATE TABLE IF NOT EXISTS "Review" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "cycleId" TEXT,
    "goalId" TEXT,
    "periodStart" TEXT NOT NULL,
    "periodEnd" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "note" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Review_userId_scope_createdAt_idx" ON "Review"("userId", "scope", "createdAt");
CREATE INDEX IF NOT EXISTS "Review_userId_cycleId_idx" ON "Review"("userId", "cycleId");
CREATE INDEX IF NOT EXISTS "Review_id_userId_revision_idx" ON "Review"("id", "userId", "revision");

DO $$ BEGIN
  ALTER TABLE "Review" ADD CONSTRAINT "Review_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
