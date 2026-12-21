-- Wave 2: dataset generation after reset, and detach financial rows on account deletion.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "datasetGeneration" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "Subscription" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "anonymizedAt" TIMESTAMP(3);

ALTER TABLE "Subscription" DROP CONSTRAINT IF EXISTS "Subscription_userId_fkey";
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
