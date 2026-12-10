-- No active users: drop unused DayStatus.FROZEN, rename BURNED → INCOMPLETE,
-- and normalize any residual Cycle.meaningSource='legacy_default' to 'user'.
-- Must sort after 20261210_s2_* (meaningSource) and prior DayStatus baseline.

-- 1) DayStatus enum rebuild (Postgres cannot drop/rename enum values in-place safely).
CREATE TYPE "DayStatus_new" AS ENUM ('STANDARD', 'INCOMPLETE');

ALTER TABLE "DailyLog" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "DailyLog"
  ALTER COLUMN "status" TYPE "DayStatus_new"
  USING (
    CASE
      WHEN "status"::text = 'BURNED' THEN 'INCOMPLETE'::"DayStatus_new"
      WHEN "status"::text = 'FROZEN' THEN 'INCOMPLETE'::"DayStatus_new"
      ELSE 'STANDARD'::"DayStatus_new"
    END
  );

DROP TYPE "DayStatus";
ALTER TYPE "DayStatus_new" RENAME TO "DayStatus";

ALTER TABLE "DailyLog"
  ALTER COLUMN "status" SET DEFAULT 'STANDARD'::"DayStatus";

-- 2) meaningSource: authored-only (no legacy fingerprint path).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'Cycle'
      AND column_name = 'meaningSource'
  ) THEN
    UPDATE "Cycle"
    SET "meaningSource" = 'user'
    WHERE "meaningSource" <> 'user';
  END IF;
END $$;
