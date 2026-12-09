-- S3 Goals data layer: Goal, GoalHabit, GoalCheckin (additive). Review already exists from S2.

CREATE TABLE IF NOT EXISTS "Goal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "parentId" TEXT,
    "title" TEXT NOT NULL,
    "meaning" TEXT,
    "dimension" TEXT,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "endedAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Goal_userId_status_idx" ON "Goal"("userId", "status");
CREATE INDEX IF NOT EXISTS "Goal_parentId_idx" ON "Goal"("parentId");
CREATE INDEX IF NOT EXISTS "Goal_id_userId_revision_idx" ON "Goal"("id", "userId", "revision");

DO $$ BEGIN
  ALTER TABLE "Goal" ADD CONSTRAINT "Goal_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Goal" ADD CONSTRAINT "Goal_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "GoalHabit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "doneDefinition" TEXT,
    "minimumVersion" TEXT,
    "bankItemId" TEXT,
    "bankVersion" INTEGER,
    "dimension" TEXT,
    "daysOfWeek" INTEGER[] DEFAULT ARRAY[0,1,2,3,4,5,6]::INTEGER[],
    "archivedAt" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoalHabit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "GoalHabit_userId_goalId_idx" ON "GoalHabit"("userId", "goalId");
CREATE INDEX IF NOT EXISTS "GoalHabit_id_userId_revision_idx" ON "GoalHabit"("id", "userId", "revision");

DO $$ BEGIN
  ALTER TABLE "GoalHabit" ADD CONSTRAINT "GoalHabit_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "GoalHabit" ADD CONSTRAINT "GoalHabit_goalId_fkey"
    FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "GoalCheckin" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalHabitId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "lastClientOperationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GoalCheckin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoalCheckin_goalHabitId_date_key" ON "GoalCheckin"("goalHabitId", "date");
CREATE INDEX IF NOT EXISTS "GoalCheckin_userId_date_idx" ON "GoalCheckin"("userId", "date");
CREATE INDEX IF NOT EXISTS "GoalCheckin_id_userId_revision_idx" ON "GoalCheckin"("id", "userId", "revision");

DO $$ BEGIN
  ALTER TABLE "GoalCheckin" ADD CONSTRAINT "GoalCheckin_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "GoalCheckin" ADD CONSTRAINT "GoalCheckin_goalHabitId_fkey"
    FOREIGN KEY ("goalHabitId") REFERENCES "GoalHabit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Additive index on Review.goalId (column already existed from S2).
CREATE INDEX IF NOT EXISTS "Review_userId_goalId_idx" ON "Review"("userId", "goalId");
