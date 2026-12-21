-- PRD wave 5 (ADR-040): one Cycle Pass replaces the monthly guide and VIP.
-- No real users yet (owner, 2026-12-14; ADR-020): the VIP/guide columns are dropped, not kept.
-- Any pass end already granted carries over as the pass end (the later of the two dates).

ALTER TABLE "User" ADD COLUMN "passPlanId" TEXT;
ALTER TABLE "User" ADD COLUMN "passExpiresAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "passPausedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "passLastPauseAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "freeSeasonEndsOn" TEXT;

UPDATE "User"
SET "passExpiresAt" = GREATEST("vipExpiresAt", "bootcampExpiresAt"),
    "passPlanId" = 'cycle_pass_90d'
WHERE "vipExpiresAt" IS NOT NULL OR "bootcampExpiresAt" IS NOT NULL;

DROP INDEX IF EXISTS "User_isVip_idx";
DROP INDEX IF EXISTS "User_bootcampExpiresAt_idx";

ALTER TABLE "User" DROP COLUMN "tier";
ALTER TABLE "User" DROP COLUMN "isVip";
ALTER TABLE "User" DROP COLUMN "vipSince";
ALTER TABLE "User" DROP COLUMN "vipExpiresAt";
ALTER TABLE "User" DROP COLUMN "bootcampExpiresAt";

CREATE INDEX "User_passExpiresAt_idx" ON "User"("passExpiresAt");

-- VIP is gone from the role vocabulary too; UserTier was never a column type (tier was text).
UPDATE "User" SET "role" = 'FREE' WHERE "role" = 'VIP';
ALTER TYPE "UserRole" RENAME TO "UserRole_old";
CREATE TYPE "UserRole" AS ENUM ('FREE', 'ADMIN');
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole" USING ("role"::text::"UserRole");
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'FREE';
DROP TYPE "UserRole_old";
DROP TYPE IF EXISTS "UserTier";
