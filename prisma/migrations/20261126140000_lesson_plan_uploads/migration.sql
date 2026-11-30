-- Additive migration: instructor lesson-plan uploads and scheduled lesson times.

-- CreateEnum
CREATE TYPE "LessonPlanStatus" AS ENUM ('UPLOADED', 'EXTRACTING', 'REVIEW_READY', 'FAILED', 'PUBLISHED', 'SUPERSEDED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "timeZone" TEXT;

-- AlterTable
ALTER TABLE "Cohort" ADD COLUMN "timeZone" TEXT NOT NULL DEFAULT 'Africa/Harare';

-- AlterTable
ALTER TABLE "TeachingPlan"
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "approvedById" TEXT;

-- AlterTable
ALTER TABLE "TeachingPlanItem"
  ADD COLUMN "resources" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "achievements" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "assignments" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "assessments" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "isAssessment" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "startMinutes" INTEGER,
  ADD COLUMN "endMinutes" INTEGER,
  ADD COLUMN "timeZone" TEXT,
  ADD COLUMN "startsAtUtc" TIMESTAMP(3),
  ADD COLUMN "endsAtUtc" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "LessonPlanUpload" (
    "id" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "status" "LessonPlanStatus" NOT NULL DEFAULT 'UPLOADED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "cohortId" TEXT,
    "curriculumId" TEXT,
    "instructorId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "weekStart" TIMESTAMP(3),
    "timeZone" TEXT,
    "extractedJson" JSONB,
    "errorMessage" TEXT,
    "extractedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "planId" TEXT,
    "previousUploadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonPlanUpload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LessonPlanUpload_storageKey_key" ON "LessonPlanUpload"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "LessonPlanUpload_planId_key" ON "LessonPlanUpload"("planId");

-- CreateIndex
CREATE INDEX "LessonPlanUpload_cohortId_createdAt_idx" ON "LessonPlanUpload"("cohortId", "createdAt");

-- CreateIndex
CREATE INDEX "LessonPlanUpload_status_createdAt_idx" ON "LessonPlanUpload"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LessonPlanUpload_uploadedById_idx" ON "LessonPlanUpload"("uploadedById");

-- AddForeignKey
ALTER TABLE "LessonPlanUpload" ADD CONSTRAINT "LessonPlanUpload_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlanUpload" ADD CONSTRAINT "LessonPlanUpload_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "Curriculum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlanUpload" ADD CONSTRAINT "LessonPlanUpload_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "Instructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlanUpload" ADD CONSTRAINT "LessonPlanUpload_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlanUpload" ADD CONSTRAINT "LessonPlanUpload_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TeachingPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlanUpload" ADD CONSTRAINT "LessonPlanUpload_previousUploadId_fkey" FOREIGN KEY ("previousUploadId") REFERENCES "LessonPlanUpload"("id") ON DELETE SET NULL ON UPDATE CASCADE;
