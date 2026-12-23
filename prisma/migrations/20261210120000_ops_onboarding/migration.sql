-- Ops › Onboarding, offline payments and set-password link states
-- (Claude Design v96). Additive only.

-- AlterTable
ALTER TABLE "Broker" ADD COLUMN     "checkinDay2" TEXT,
ADD COLUMN     "checkinDay9" TEXT,
ADD COLUMN     "opsOwnerId" TEXT,
ADD COLUMN     "paidUntil" DATE,
ADD COLUMN     "setupStep" INTEGER,
ADD COLUMN     "setupStepSince" TIMESTAMP(3),
ADD COLUMN     "setupWaiting" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "OnboardingNote" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "byId" TEXT,
    "byName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnboardingNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrokerPayment" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "units" INTEGER NOT NULL,
    "months" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "paidOn" DATE NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT NOT NULL DEFAULT '',
    "activeFrom" DATE NOT NULL,
    "activeUntil" DATE NOT NULL,
    "recordedById" TEXT,
    "recordedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BrokerPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OnboardingNote_brokerId_createdAt_idx" ON "OnboardingNote"("brokerId", "createdAt");

-- CreateIndex
CREATE INDEX "BrokerPayment_brokerId_createdAt_idx" ON "BrokerPayment"("brokerId", "createdAt");

-- AddForeignKey
ALTER TABLE "Broker" ADD CONSTRAINT "Broker_opsOwnerId_fkey" FOREIGN KEY ("opsOwnerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingNote" ADD CONSTRAINT "OnboardingNote_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerPayment" ADD CONSTRAINT "BrokerPayment_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The new module. Must match MODULES in lib/modules.ts (a test checks this).
INSERT INTO "Module" ("id", "key", "name", "description", "sortOrder") VALUES
  ('module_onboarding', 'onboarding', 'Onboarding', 'Follow new accounts: check-ins, trials and offline payments', 60);

-- Super Admin gets every module.
INSERT INTO "RoleModule" ("roleId", "moduleId")
SELECT 'role_super_admin', "id" FROM "Module"
ON CONFLICT DO NOTHING;
