-- Claude Design v110 (28 Dec 2026): a name for each unit, and "Bookings you
-- already have". Additive only: new columns with defaults or nullable.

-- AlterTable
ALTER TABLE "UnitType" ADD COLUMN "unitNames" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "ChannelBooking" ADD COLUMN "importState" TEXT,
ADD COLUMN "importPrev" TEXT;

-- AlterTable
ALTER TABLE "Broker" ADD COLUMN "bookingsPulledAt" TIMESTAMP(3),
ADD COLUMN "bookingsPulledFrom" TEXT[] DEFAULT ARRAY[]::TEXT[];
