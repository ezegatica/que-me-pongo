-- Drop NextAuth tables
DROP TABLE IF EXISTS "Account" CASCADE;
DROP TABLE IF EXISTS "Session" CASCADE;
DROP TABLE IF EXISTS "VerificationToken" CASCADE;

-- Remove redundant profile columns now owned by Gati SSO
ALTER TABLE "User"
  DROP COLUMN IF EXISTS "name",
  DROP COLUMN IF EXISTS "emailVerified",
  DROP COLUMN IF EXISTS "image";

