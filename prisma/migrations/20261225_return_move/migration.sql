-- ADR-042 §1: the accepted «حرکت بازگشت» of one day and whether it was done.
-- Additive and nullable: code that does not know these columns neither reads nor writes them.

ALTER TABLE "DailyLog" ADD COLUMN "returnMove" TEXT;
ALTER TABLE "DailyLog" ADD COLUMN "returnMoveDone" BOOLEAN;
