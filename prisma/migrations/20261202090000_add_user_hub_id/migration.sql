CREATE TABLE "Hub" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hub_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Hub" ("id", "name", "city", "updatedAt") VALUES
    ('nicki-keszler-harare', 'Nicki Keszler Innovation Hub', 'Harare', CURRENT_TIMESTAMP),
    ('dzikwa-trust-harare', 'Dzikwa Trust Innovation Hub', 'Harare', CURRENT_TIMESTAMP),
    ('mufakose-harare', 'Mufakose Innovation Hub', 'Harare', CURRENT_TIMESTAMP),
    ('warren-park-harare', 'Warren Park Innovation Hub', 'Harare', CURRENT_TIMESTAMP),
    ('kambuzuma-harare', 'Kambuzuma Innovation Hub', 'Harare', CURRENT_TIMESTAMP),
    ('mbore-harare', 'Mbore Innovation Hub', 'Harare', CURRENT_TIMESTAMP),
    ('nedbank-bulawayo', 'Nedbank Innovation Hub', 'Bulawayo', CURRENT_TIMESTAMP),
    ('vincent-bohlen-victoria-falls', 'Vincent Bohlen Innovation Hub', 'Victoria Falls', CURRENT_TIMESTAMP),
    ('gwayi-matabeleland-north', 'Gwayi Innovation Hub', 'Matabeleland North', CURRENT_TIMESTAMP),
    ('jafuta-victoria-falls', 'Jafuta Innovation Hub', 'Victoria Falls', CURRENT_TIMESTAMP),
    ('gokwe', 'Gokwe Innovation Hub', 'Gokwe', CURRENT_TIMESTAMP),
    ('chitungwiza', 'Chitungwiza Innovation Hub', 'Chitungwiza', CURRENT_TIMESTAMP),
    ('sizinda-bulawayo', 'Sizinda Innovation Hub', 'Bulawayo', CURRENT_TIMESTAMP);

ALTER TABLE "User" ADD COLUMN "hubId" TEXT;
ALTER TABLE "Cohort" ADD COLUMN "hubId" TEXT;
ALTER TABLE "Curriculum" ADD COLUMN "hubId" TEXT;
ALTER TABLE "RegistrationInvitation" ADD COLUMN "hubId" TEXT;

UPDATE "User" SET "hubId" = 'vincent-bohlen-victoria-falls';
UPDATE "Cohort" SET "hubId" = 'vincent-bohlen-victoria-falls';
UPDATE "Curriculum" SET "hubId" = 'vincent-bohlen-victoria-falls';
UPDATE "RegistrationInvitation" AS invitation
SET "hubId" = COALESCE(
    (SELECT "hubId" FROM "User" WHERE "id" = invitation."createdById"),
    'vincent-bohlen-victoria-falls'
);

ALTER TABLE "User" ALTER COLUMN "hubId" SET NOT NULL;
ALTER TABLE "Cohort" ALTER COLUMN "hubId" SET NOT NULL;
ALTER TABLE "Curriculum" ALTER COLUMN "hubId" SET NOT NULL;
ALTER TABLE "RegistrationInvitation" ALTER COLUMN "hubId" SET NOT NULL;

CREATE INDEX "User_hubId_idx" ON "User"("hubId");
CREATE INDEX "Cohort_hubId_idx" ON "Cohort"("hubId");
CREATE INDEX "Curriculum_hubId_idx" ON "Curriculum"("hubId");
CREATE INDEX "RegistrationInvitation_hubId_idx" ON "RegistrationInvitation"("hubId");

ALTER TABLE "User" ADD CONSTRAINT "User_hubId_fkey"
    FOREIGN KEY ("hubId") REFERENCES "Hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cohort" ADD CONSTRAINT "Cohort_hubId_fkey"
    FOREIGN KEY ("hubId") REFERENCES "Hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Curriculum" ADD CONSTRAINT "Curriculum_hubId_fkey"
    FOREIGN KEY ("hubId") REFERENCES "Hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RegistrationInvitation" ADD CONSTRAINT "RegistrationInvitation_hubId_fkey"
    FOREIGN KEY ("hubId") REFERENCES "Hub"("id") ON DELETE RESTRICT ON UPDATE CASCADE;