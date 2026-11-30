-- CreateEnum
CREATE TYPE "CurriculumType" AS ENUM ('CRASH_COURSE', 'SPECIALISATION');

-- AlterTable
ALTER TABLE "Student" ADD COLUMN "specialisationId" TEXT;

-- CreateTable
CREATE TABLE "Curriculum" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "CurriculumType" NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Curriculum_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CurriculumModule" (
    "id" TEXT NOT NULL,
    "curriculumId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "learningOutcomes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CurriculumModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CurriculumTopic" (
    "id" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "learningOutcomes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CurriculumTopic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Curriculum_code_key" ON "Curriculum"("code");

-- CreateIndex
CREATE INDEX "Curriculum_type_isActive_idx" ON "Curriculum"("type", "isActive");

-- CreateIndex
CREATE INDEX "CurriculumModule_curriculumId_number_idx" ON "CurriculumModule"("curriculumId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CurriculumModule_curriculumId_number_key" ON "CurriculumModule"("curriculumId", "number");

-- CreateIndex
CREATE INDEX "CurriculumTopic_moduleId_number_idx" ON "CurriculumTopic"("moduleId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "CurriculumTopic_moduleId_number_key" ON "CurriculumTopic"("moduleId", "number");

-- CreateIndex
CREATE INDEX "Student_specialisationId_idx" ON "Student"("specialisationId");

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_specialisationId_fkey" FOREIGN KEY ("specialisationId") REFERENCES "Curriculum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumModule" ADD CONSTRAINT "CurriculumModule_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "Curriculum"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumTopic" ADD CONSTRAINT "CurriculumTopic_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "CurriculumModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
