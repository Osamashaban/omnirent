-- Ops › Settings › Trial and plans (Claude Design v97). Additive only: two
-- new tables and one new module. Nothing existing changes.

-- CreateTable
CREATE TABLE "SiteSettings" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "byId" TEXT,
    "byName" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSettingChange" (
    "id" TEXT NOT NULL,
    "textEn" TEXT NOT NULL,
    "textAr" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "byId" TEXT,
    "byName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteSettingChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SiteSettingChange_createdAt_idx" ON "SiteSettingChange"("createdAt");

-- The new module. Must match MODULES in lib/modules.ts (a test checks this).
INSERT INTO "Module" ("id", "key", "name", "description", "sortOrder") VALUES
  ('module_trial_plans', 'trial_plans', 'Trial and plans', 'Trial length, plans, prices, features and the WhatsApp contact', 70);

-- Super Admin gets every module.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT 'role_super_admin', "id" FROM "Module"
ON CONFLICT DO NOTHING;
