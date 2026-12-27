-- Claude Design 27 Dec 2026: archive guests and leads, change sign-in email.
-- Additive only: new nullable or defaulted columns and one new table.

-- AlterTable
ALTER TABLE "Guest" ADD COLUMN "archivedAt" TIMESTAMP(3),
ADD COLUMN "archivedByName" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "archivedAt" TIMESTAMP(3),
ADD COLUMN "archivedByName" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "BrokerUser" ADD COLUMN "emailChangeFails" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "emailChangeLockedUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EmailChange" (
    "id" TEXT NOT NULL,
    "brokerUserId" TEXT NOT NULL,
    "oldEmail" TEXT NOT NULL,
    "newEmail" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "stopHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "endedHow" TEXT NOT NULL DEFAULT '',
    "lang" TEXT NOT NULL DEFAULT 'ar',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailChange_tokenHash_key" ON "EmailChange"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "EmailChange_stopHash_key" ON "EmailChange"("stopHash");

-- CreateIndex
CREATE INDEX "EmailChange_brokerUserId_createdAt_idx" ON "EmailChange"("brokerUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "EmailChange" ADD CONSTRAINT "EmailChange_brokerUserId_fkey" FOREIGN KEY ("brokerUserId") REFERENCES "BrokerUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
