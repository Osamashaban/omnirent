-- Design v103: Owner account settings (Team, Roles and access, Ownership,
-- Plan and billing, My profile). Additive only: new columns with defaults or
-- empty, two new tables. Existing people get their roles on the first page
-- load after this ships (lib/team-data.ts ensureTeam): the first person at
-- each company becomes the Owner, anyone else an Admin.

-- AlterTable
ALTER TABLE "Broker" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "closedByName" TEXT;

-- AlterTable
ALTER TABLE "BrokerUser" ADD COLUMN     "allProperties" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "autoAddProperties" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "deactivatedAt" TIMESTAMP(3),
ADD COLUMN     "propertyIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "roleId" TEXT;

-- AlterTable
ALTER TABLE "PhoneCode" ADD COLUMN     "purpose" TEXT NOT NULL DEFAULT 'signup';

-- CreateTable
CREATE TABLE "BrokerRole" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT,
    "access" JSONB NOT NULL,
    "seesMoney" BOOLEAN NOT NULL DEFAULT true,
    "seesContacts" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrokerRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrokerTeamLog" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BrokerTeamLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BrokerRole_brokerId_idx" ON "BrokerRole"("brokerId");

-- CreateIndex
CREATE INDEX "BrokerTeamLog_brokerId_createdAt_idx" ON "BrokerTeamLog"("brokerId", "createdAt");

-- CreateIndex
CREATE INDEX "BrokerUser_roleId_idx" ON "BrokerUser"("roleId");

-- AddForeignKey
ALTER TABLE "BrokerUser" ADD CONSTRAINT "BrokerUser_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "BrokerRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerRole" ADD CONSTRAINT "BrokerRole_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerTeamLog" ADD CONSTRAINT "BrokerTeamLog_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

