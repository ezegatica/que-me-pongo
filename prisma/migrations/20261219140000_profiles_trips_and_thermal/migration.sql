-- AlterTable: User
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "thermalSensitivity" VARCHAR(16) NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS "activeProfileId" INTEGER;

-- CreateTable: Profile
CREATE TABLE IF NOT EXISTS "Profile" (
  "id" SERIAL NOT NULL,
  "userId" TEXT NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "icon" VARCHAR(32) NOT NULL DEFAULT 'shirt',
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Profile_userId_idx" ON "Profile"("userId");

ALTER TABLE "Profile"
  ADD CONSTRAINT "Profile_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: Report
ALTER TABLE "Report"
  ADD COLUMN IF NOT EXISTS "apparentTemp" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "profileId" INTEGER,
  ADD COLUMN IF NOT EXISTS "comfortFeedback" VARCHAR(16);

CREATE INDEX IF NOT EXISTS "Report_userId_profileId_idx" ON "Report"("userId", "profileId");
CREATE INDEX IF NOT EXISTS "Report_userId_date_idx" ON "Report"("userId", "date");

ALTER TABLE "Report"
  ADD CONSTRAINT "Report_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: RawReport
ALTER TABLE "RawReport"
  ADD COLUMN IF NOT EXISTS "apparent_temp" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "precipitation_prob" INTEGER;

-- CreateTable: Trip
CREATE TABLE IF NOT EXISTS "Trip" (
  "id" SERIAL NOT NULL,
  "userId" TEXT NOT NULL,
  "profileId" INTEGER,
  "name" VARCHAR(100) NOT NULL,
  "cityName" TEXT NOT NULL,
  "cityCountry" TEXT NOT NULL,
  "cityLat" DOUBLE PRECISION NOT NULL,
  "cityLon" DOUBLE PRECISION NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Trip_userId_startDate_idx" ON "Trip"("userId", "startDate");

ALTER TABLE "Trip"
  ADD CONSTRAINT "Trip_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Trip"
  ADD CONSTRAINT "Trip_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: create default "Día a día" profile for every existing user
INSERT INTO "Profile" ("userId", "name", "icon", "isDefault")
SELECT u."id", 'Día a día', 'shirt', true
FROM "User" u
WHERE NOT EXISTS (
  SELECT 1 FROM "Profile" p WHERE p."userId" = u."id" AND p."isDefault" = true
);

-- Assign activeProfileId to each user
UPDATE "User" u
SET "activeProfileId" = p."id"
FROM "Profile" p
WHERE p."userId" = u."id"
  AND p."isDefault" = true
  AND u."activeProfileId" IS NULL;

-- Assign existing reports to the user's default profile
UPDATE "Report" r
SET "profileId" = p."id"
FROM "Profile" p
WHERE p."userId" = r."userId"
  AND p."isDefault" = true
  AND r."profileId" IS NULL;
