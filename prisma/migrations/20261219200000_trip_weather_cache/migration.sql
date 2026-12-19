-- AlterTable: Trip weather cache
ALTER TABLE "Trip"
  ADD COLUMN IF NOT EXISTS "weatherData" JSONB,
  ADD COLUMN IF NOT EXISTS "weatherUpdatedAt" TIMESTAMP(3);
