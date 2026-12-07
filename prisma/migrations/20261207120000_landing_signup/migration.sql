-- CreateEnum
CREATE TYPE "BrokerSource" AS ENUM ('OPS_INVITE', 'SELF_SIGNUP');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TokenType" ADD VALUE 'SETUP';
ALTER TYPE "TokenType" ADD VALUE 'WELCOME';

-- AlterTable
ALTER TABLE "Broker" ADD COLUMN     "planId" TEXT,
ADD COLUMN     "platforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "propertyKind" TEXT,
ADD COLUMN     "signupCity" TEXT,
ADD COLUMN     "signupLang" TEXT,
ADD COLUMN     "source" "BrokerSource" NOT NULL DEFAULT 'OPS_INVITE',
ADD COLUMN     "trialEndsAt" TIMESTAMP(3),
ADD COLUMN     "unitsRange" TEXT,
ALTER COLUMN "mainCityId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PhoneCode" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "wrongTries" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "signupTokenHash" TEXT,
    "usedAt" TIMESTAMP(3),
    "brokerUserId" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "units" TEXT NOT NULL,
    "platforms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "message" TEXT,
    "lang" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'landing',
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhoneCode_signupTokenHash_key" ON "PhoneCode"("signupTokenHash");

-- CreateIndex
CREATE INDEX "PhoneCode_phone_createdAt_idx" ON "PhoneCode"("phone", "createdAt");

-- CreateIndex
CREATE INDEX "PhoneCode_ip_createdAt_idx" ON "PhoneCode"("ip", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");

-- CreateIndex
CREATE INDEX "Lead_ip_createdAt_idx" ON "Lead"("ip", "createdAt");

