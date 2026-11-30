UPDATE "CurriculumDocument"
SET "status" = 'DRAFT_READY'
WHERE "extractedAt" IS NOT NULL
  AND "extractedJson" IS NOT NULL;

UPDATE "TeachingPlan"
SET "status" = 'DRAFT'
WHERE "status" = 'PUBLISHED';