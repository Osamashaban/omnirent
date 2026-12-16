-- Reviews (Claude Design v105). Additive only: one new table. Plans'
-- modules and account extras live in the existing SiteSettings JSON, so
-- nothing else changes.

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "brokerId" TEXT NOT NULL,
    "propertyId" TEXT,
    "channexId" TEXT NOT NULL,
    "channexPropertyId" TEXT NOT NULL DEFAULT '',
    "ota" TEXT NOT NULL,
    "otaReservationId" TEXT NOT NULL DEFAULT '',
    "bookingId" TEXT,
    "guestName" TEXT NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "score" DOUBLE PRECISION NOT NULL,
    "scores" JSONB NOT NULL DEFAULT '[]',
    "reply" TEXT NOT NULL DEFAULT '',
    "repliedAt" TIMESTAMP(3),
    "repliedBy" TEXT NOT NULL DEFAULT '',
    "replyPending" BOOLEAN NOT NULL DEFAULT false,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "checkoutOn" DATE,
    "guestReviewSentAt" TIMESTAMP(3),
    "guestReviewBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Review_channexId_key" ON "Review"("channexId");

-- CreateIndex
CREATE INDEX "Review_brokerId_receivedAt_idx" ON "Review"("brokerId", "receivedAt");

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker"("id") ON DELETE CASCADE ON UPDATE CASCADE;
