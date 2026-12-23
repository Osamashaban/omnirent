-- Channex certification: the queue that carries calendar saves to Channex.
-- Additive only: one new nullable column and one new table (ChannexCall).

-- AlterTable
ALTER TABLE "CalendarChange" ADD COLUMN     "claimedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ChannexCall" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "channexPropertyId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "status" INTEGER NOT NULL,
    "taskId" TEXT,
    "valueCount" INTEGER NOT NULL DEFAULT 0,
    "payload" JSONB,
    "warnings" JSONB,
    "changeIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChannexCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChannexCall_createdAt_idx" ON "ChannexCall"("createdAt");

-- CreateIndex
CREATE INDEX "ChannexCall_channexPropertyId_kind_createdAt_idx" ON "ChannexCall"("channexPropertyId", "kind", "createdAt");
