-- Wave 5 / offer alignment: one tier vocabulary (free | bootcamp | vip_samurai).
-- The legacy default "ronin_free" and the unused names "daimyo_master" / "shogun_elite" are gone.
-- Entitlement is carried by isVip / vipExpiresAt / bootcampExpiresAt, not by the tier label,
-- so these updates never grant or revoke access. Idempotent.

ALTER TABLE "User" ALTER COLUMN "tier" SET DEFAULT 'free';
UPDATE "User" SET "tier" = 'free' WHERE "tier" = 'ronin_free';
UPDATE "User" SET "tier" = 'vip_samurai' WHERE "tier" IN ('daimyo_master', 'shogun_elite');
