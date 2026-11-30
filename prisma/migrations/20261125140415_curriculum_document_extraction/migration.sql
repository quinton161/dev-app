-- AlterTable
ALTER TABLE "CurriculumDocument" ADD COLUMN     "extractedAt" TIMESTAMP(3),
ADD COLUMN     "extractedJson" JSONB;
