-- Home page and set-up checklist (Claude Design App_Home, v94). Additive only.

-- AlterTable
ALTER TABLE "Broker" ADD COLUMN "liveAt" TIMESTAMP(3),
ADD COLUMN "homeChecklistHidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "bookingsConfirmedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SetupCall" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "time" TEXT NOT NULL,
    "lang" TEXT NOT NULL,
    "bookedById" TEXT,
    "bookedByName" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'booked',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SetupCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SetupCall_brokerId_createdAt_idx" ON "SetupCall"("brokerId", "createdAt");

-- AddForeignKey
ALTER TABLE "SetupCall" ADD CONSTRAINT "SetupCall_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
