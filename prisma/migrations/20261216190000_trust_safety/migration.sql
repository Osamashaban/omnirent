-- Trust and safety (Claude Design v106). Additive only: new columns with
-- defaults, one new table (OpsLog) and one new module (Payments).

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "approvalNeeded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "requestedById" TEXT,
ADD COLUMN     "requestedByName" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "RoleModule" ADD COLUMN     "level" TEXT NOT NULL DEFAULT 'act';

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "reviewOk" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "ChannelBooking" ADD COLUMN     "cancelReason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "checkedInAt" TIMESTAMP(3),
ADD COLUMN     "checkedOutAt" TIMESTAMP(3),
ADD COLUMN     "conflictReason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "noShowAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "BrokerPayment" ADD COLUMN     "diffReason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "expectedCents" INTEGER,
ADD COLUMN     "receiptSent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "voidReason" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedBy" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "OpsLog" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "byId" TEXT,
    "byName" TEXT NOT NULL DEFAULT '',
    "brokerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpsLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OpsLog_createdAt_idx" ON "OpsLog"("createdAt");

-- CreateIndex
CREATE INDEX "OpsLog_brokerId_createdAt_idx" ON "OpsLog"("brokerId", "createdAt");


-- The new module. Must match MODULES in lib/modules.ts (a test checks this).
-- Recording offline payments used to come with Onboarding; it is now its own
-- module so a role can see payments without recording them.
INSERT INTO "Module" ("id", "key", "name", "description", "sortOrder") VALUES
  ('module_payments', 'payments', 'Payments', 'Record and void offline payments', 6)
ON CONFLICT ("key") DO NOTHING;

-- Super Admin gets every module.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT 'role_super_admin', "id" FROM "Module"
ON CONFLICT DO NOTHING;

-- Nobody loses what they could do before: roles that had Onboarding (and so
-- could record payments) get Payments too.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT rm."roleId", m."id" FROM "RoleModule" rm
JOIN "Module" o ON o."id" = rm."moduleId" AND o."key" = 'onboarding'
CROSS JOIN "Module" m
WHERE m."key" = 'payments'
ON CONFLICT DO NOTHING;
