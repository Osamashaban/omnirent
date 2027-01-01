-- Claude Design v111 (Channels enhancements): calendar links, price per unit
-- type and platform, min stay and closed nights on one platform. Additive
-- only: new tables, and new columns with defaults or nullable.

-- AlterTable
ALTER TABLE "ChannelAccount" ADD COLUMN     "minStay" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "priceAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "priceKind" TEXT NOT NULL DEFAULT 'pct';

-- AlterTable
ALTER TABLE "ChannelLink" ADD COLUMN     "ownPlans" JSONB,
ADD COLUMN     "priceValue" INTEGER;

-- CreateTable
CREATE TABLE "IcalLink" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "unitTypeId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "importUrl" TEXT,
    "exportToken" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "status" TEXT,
    "nights" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IcalLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IcalBlock" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "unitTypeId" TEXT NOT NULL,
    "start" DATE NOT NULL,
    "end" DATE NOT NULL,

    CONSTRAINT "IcalBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChannelClosure" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "unitTypeId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChannelClosure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IcalLink_exportToken_key" ON "IcalLink"("exportToken");

-- CreateIndex
CREATE INDEX "IcalLink_brokerId_idx" ON "IcalLink"("brokerId");

-- CreateIndex
CREATE INDEX "IcalLink_unitTypeId_idx" ON "IcalLink"("unitTypeId");

-- CreateIndex
CREATE INDEX "IcalBlock_unitTypeId_start_idx" ON "IcalBlock"("unitTypeId", "start");

-- CreateIndex
CREATE INDEX "IcalBlock_linkId_idx" ON "IcalBlock"("linkId");

-- CreateIndex
CREATE INDEX "ChannelClosure_brokerId_idx" ON "ChannelClosure"("brokerId");

-- CreateIndex
CREATE UNIQUE INDEX "ChannelClosure_unitTypeId_platform_date_key" ON "ChannelClosure"("unitTypeId", "platform", "date");

-- AddForeignKey
ALTER TABLE "IcalLink" ADD CONSTRAINT "IcalLink_unitTypeId_fkey" FOREIGN KEY ("unitTypeId") REFERENCES "UnitType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IcalBlock" ADD CONSTRAINT "IcalBlock_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "IcalLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChannelClosure" ADD CONSTRAINT "ChannelClosure_unitTypeId_fkey" FOREIGN KEY ("unitTypeId") REFERENCES "UnitType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

