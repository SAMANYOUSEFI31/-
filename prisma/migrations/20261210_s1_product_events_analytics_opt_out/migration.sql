-- S1 Foundations: analytics opt-out + ProductEvent table (additive only).

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "analyticsOptOut" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "ProductEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "props" JSONB NOT NULL,
    "clientTs" TIMESTAMP(3) NOT NULL,
    "serverTs" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sessionId" TEXT,
    "appVersion" TEXT,
    CONSTRAINT "ProductEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProductEvent_name_serverTs_idx" ON "ProductEvent"("name", "serverTs");
CREATE INDEX IF NOT EXISTS "ProductEvent_userId_serverTs_idx" ON "ProductEvent"("userId", "serverTs");

DO $$ BEGIN
  ALTER TABLE "ProductEvent" ADD CONSTRAINT "ProductEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
