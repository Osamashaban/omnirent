-- Alerts (Claude Design App_Alerts and Ops_Alerts, v104): the Alert and
-- AlertNote tables, alert settings on each team member, and the new Ops
-- module "Alerts". Additive only: two new tables, one new column with a
-- default, one module row.

-- AlterTable
ALTER TABLE "BrokerUser" ADD COLUMN     "alertPrefs" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT '',
    "propertyId" TEXT,
    "unitTypeId" TEXT,
    "key" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "requestId" TEXT,
    "bookingId" TEXT,
    "issueId" TEXT,
    "channexBookingId" TEXT,
    "channexChannelId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "fixedAt" TIMESTAMP(3),
    "fixedBy" TEXT NOT NULL DEFAULT '',
    "fixedHow" TEXT NOT NULL DEFAULT '',
    "sentTo" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "emailSent" BOOLEAN NOT NULL DEFAULT false,
    "waStatus" TEXT NOT NULL DEFAULT 'none',
    "waMessageId" TEXT,
    "reminderAt" TIMESTAMP(3),
    "opsOwnerId" TEXT,
    "opsOwnerName" TEXT NOT NULL DEFAULT '',
    "opsClosedAt" TIMESTAMP(3),
    "opsClosedBy" TEXT NOT NULL DEFAULT '',
    "opsClosedNote" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertNote" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlertNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Alert_brokerId_status_idx" ON "Alert"("brokerId", "status");

-- CreateIndex
CREATE INDEX "Alert_status_level_idx" ON "Alert"("status", "level");

-- CreateIndex
CREATE INDEX "Alert_key_idx" ON "Alert"("key");

-- CreateIndex
CREATE INDEX "AlertNote_alertId_idx" ON "AlertNote"("alertId");

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertNote" ADD CONSTRAINT "AlertNote_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The new module. Must match MODULES in lib/modules.ts (a test checks this).
INSERT INTO "Module" ("id", "key", "name", "description", "sortOrder") VALUES
  ('module_alerts', 'alerts', 'Alerts', 'Problems across every account: follow up on the ones still open', 5)
ON CONFLICT ("key") DO NOTHING;

-- Super Admin gets every module.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT 'role_super_admin', "id" FROM "Module"
ON CONFLICT DO NOTHING;

-- Design v104 default access: on for the Ops manager and CS manager roles,
-- where they exist.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT r."id", m."id" FROM "Role" r, "Module" m
WHERE lower(r."name") IN ('ops manager', 'cs manager')
  AND m."key" = 'alerts'
ON CONFLICT DO NOTHING;
