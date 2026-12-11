-- Design v98: Ops › Leads (follow-up fields and notes on the existing Lead
-- table) and two new modules, Leads and Properties (view only). Additive
-- only: new columns with defaults, one new table, two module rows.

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "brokerId" TEXT,
ADD COLUMN     "email" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "phoneCodeId" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'new',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "LeadNote" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "byId" TEXT,
    "byName" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT 'note',
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadNote_leadId_idx" ON "LeadNote"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_phoneCodeId_key" ON "Lead"("phoneCodeId");

-- CreateIndex
CREATE INDEX "Lead_mobile_idx" ON "Lead"("mobile");

-- CreateIndex
CREATE INDEX "Lead_status_idx" ON "Lead"("status");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadNote" ADD CONSTRAINT "LeadNote_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Leads that came from the landing form so far keep source "landing".

-- The new modules. Must match MODULES in lib/modules.ts (a test checks this).
INSERT INTO "Module" ("id", "key", "name", "description", "sortOrder") VALUES
  ('module_leads', 'leads', 'Leads', 'People who asked to be contacted or didn''t finish sign-up', 80),
  ('module_properties_view', 'properties_view', 'Properties (view only)', 'Every account''s properties, units and platforms, view only', 90)
ON CONFLICT ("key") DO NOTHING;

-- Super Admin gets every module.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT 'role_super_admin', "id" FROM "Module"
ON CONFLICT DO NOTHING;

-- Design v98 default access: the Ops manager and CS manager roles, where
-- they exist, get Onboarding, Leads and Properties.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT r."id", m."id" FROM "Role" r, "Module" m
WHERE lower(r."name") IN ('ops manager', 'cs manager')
  AND m."key" IN ('onboarding', 'leads', 'properties_view')
ON CONFLICT DO NOTHING;
