-- CreateEnum
CREATE TYPE "AttendanceSource" AS ENUM ('CHECK_IN', 'INSTRUCTOR');

-- AlterTable
ALTER TABLE "Attendance" ALTER COLUMN "lessonRecordId" DROP NOT NULL,
ADD COLUMN     "planItemId" TEXT,
ADD COLUMN     "source" "AttendanceSource" NOT NULL DEFAULT 'INSTRUCTOR',
ADD COLUMN     "checkedInAt" TIMESTAMP(3);

-- Backfill the scheduled lesson each existing attendance row belongs to, so a
-- check-in and the instructor's record share one row per student and lesson.
UPDATE "Attendance" a
SET "planItemId" = lr."planItemId"
FROM "LessonRecord" lr
WHERE a."lessonRecordId" = lr."id"
  AND a."planItemId" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_planItemId_studentId_key" ON "Attendance"("planItemId", "studentId");

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_planItemId_fkey" FOREIGN KEY ("planItemId") REFERENCES "TeachingPlanItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
