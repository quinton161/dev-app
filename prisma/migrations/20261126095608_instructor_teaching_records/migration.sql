-- CreateEnum
CREATE TYPE "LessonStatus" AS ENUM ('COMPLETED', 'PARTIAL', 'NOT_COMPLETED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- AlterTable
ALTER TABLE "ProjectAssessment" ADD COLUMN     "instructorFeedback" TEXT,
ADD COLUMN     "instructorScore" DOUBLE PRECISION,
ADD COLUMN     "overrideReason" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT;

-- CreateTable
CREATE TABLE "LessonRecord" (
    "id" TEXT NOT NULL,
    "planItemId" TEXT NOT NULL,
    "recordedById" TEXT NOT NULL,
    "status" "LessonStatus" NOT NULL DEFAULT 'COMPLETED',
    "topicsCovered" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "understanding" TEXT,
    "challenges" TEXT,
    "outstanding" TEXT,
    "deviation" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "lessonRecordId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
    "note" TEXT,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeachingReport" (
    "id" TEXT NOT NULL,
    "instructorId" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'DAILY',
    "reportDate" TIMESTAMP(3) NOT NULL,
    "weekStart" TIMESTAMP(3),
    "topicsPlanned" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "topicsCovered" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "practicalWork" TEXT,
    "participation" TEXT,
    "achievements" TEXT,
    "challenges" TEXT,
    "outstanding" TEXT,
    "nextSteps" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeachingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "awardedById" TEXT NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LessonRecord_planItemId_key" ON "LessonRecord"("planItemId");

-- CreateIndex
CREATE INDEX "LessonRecord_recordedById_idx" ON "LessonRecord"("recordedById");

-- CreateIndex
CREATE INDEX "Attendance_studentId_idx" ON "Attendance"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_lessonRecordId_studentId_key" ON "Attendance"("lessonRecordId", "studentId");

-- CreateIndex
CREATE INDEX "TeachingReport_instructorId_reportDate_idx" ON "TeachingReport"("instructorId", "reportDate");

-- CreateIndex
CREATE INDEX "TeachingReport_cohortId_reportDate_idx" ON "TeachingReport"("cohortId", "reportDate");

-- CreateIndex
CREATE INDEX "Achievement_studentId_idx" ON "Achievement"("studentId");

-- AddForeignKey
ALTER TABLE "ProjectAssessment" ADD CONSTRAINT "ProjectAssessment_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRecord" ADD CONSTRAINT "LessonRecord_planItemId_fkey" FOREIGN KEY ("planItemId") REFERENCES "TeachingPlanItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonRecord" ADD CONSTRAINT "LessonRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_lessonRecordId_fkey" FOREIGN KEY ("lessonRecordId") REFERENCES "LessonRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingReport" ADD CONSTRAINT "TeachingReport_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "Instructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingReport" ADD CONSTRAINT "TeachingReport_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Achievement" ADD CONSTRAINT "Achievement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Achievement" ADD CONSTRAINT "Achievement_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
