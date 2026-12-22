-- ADR-043: rate-limit counters shared by every serverless instance (sign-in attempts, SMS budget).
-- Additive: a new table only; code that does not know it keeps working.
-- "key" is an HMAC (no phone number or IP address is stored); rows are short-lived and expire at "resetAt".

CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "RateLimitBucket_resetAt_idx" ON "RateLimitBucket"("resetAt");
