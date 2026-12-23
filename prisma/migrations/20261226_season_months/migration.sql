-- ADR-047 §3: a pass is a number of season months, not calendar days. Additive only: the preview
-- database may be shared with another branch, so the pause columns stay in place, unread.
ALTER TABLE "User" ADD COLUMN "passMonthsLeft" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Cycle" ADD COLUMN "passMonths" INTEGER NOT NULL DEFAULT 0;

-- A pass still running (or paused) becomes whole months, rounded up in the user's favour.
UPDATE "User" u
SET "passMonthsLeft" = CEIL(EXTRACT(EPOCH FROM (r.ends - r.now)) / (30 * 86400))::int
FROM (
  SELECT "id", n.now,
    "passExpiresAt" + CASE WHEN "passPausedAt" IS NULL THEN interval '0'
      ELSE GREATEST(interval '0', LEAST(n.now, "passPausedAt" + interval '30 days') - "passPausedAt") END AS ends
  FROM "User", (SELECT now() AT TIME ZONE 'UTC' AS now) n
  WHERE "passExpiresAt" IS NOT NULL
) r
WHERE r."id" = u."id" AND r.ends > r.now;
