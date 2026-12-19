-- AlterTable: User API key
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "apiKeyHash" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "apiKeyPrefix" VARCHAR(16);

CREATE UNIQUE INDEX IF NOT EXISTS "User_apiKeyHash_key" ON "User"("apiKeyHash");

-- AlterTable: Trip shareToken
ALTER TABLE "Trip"
  ADD COLUMN IF NOT EXISTS "shareToken" VARCHAR(32);

CREATE UNIQUE INDEX IF NOT EXISTS "Trip_shareToken_key" ON "Trip"("shareToken");

-- CreateTable: PushSubscription
CREATE TABLE IF NOT EXISTS "PushSubscription" (
  "id" SERIAL NOT NULL,
  "userId" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "hour" INTEGER NOT NULL DEFAULT 8,
  "tzOffset" INTEGER NOT NULL DEFAULT -180,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "lastSentDay" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PushSubscription_endpoint_key" ON "PushSubscription"("endpoint");
CREATE INDEX IF NOT EXISTS "PushSubscription_userId_idx" ON "PushSubscription"("userId");

ALTER TABLE "PushSubscription"
  ADD CONSTRAINT "PushSubscription_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
