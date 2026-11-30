-- AlterTable
ALTER TABLE "ProjectAssessment"
    ADD COLUMN "scope" TEXT,
    ADD COLUMN "scopeRequirements" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "analyzedAt" TIMESTAMP(3),
    ADD COLUMN "analysisError" TEXT;
