-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bootcampExpiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE IF NOT EXISTS "BootcampProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "dayIndex" INTEGER NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "note" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BootcampProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "User_bootcampExpiresAt_idx" ON "User"("bootcampExpiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "BootcampProgress_userId_programId_dayIndex_key" ON "BootcampProgress"("userId", "programId", "dayIndex");
CREATE INDEX IF NOT EXISTS "BootcampProgress_userId_programId_idx" ON "BootcampProgress"("userId", "programId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "BootcampProgress" ADD CONSTRAINT "BootcampProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
