-- Hostel Rooms and beds (Claude Design v95). Additive only.
ALTER TYPE "UnitKind" ADD VALUE 'DORM';
ALTER TYPE "UnitKind" ADD VALUE 'PRIVATE';
ALTER TABLE "UnitType" ADD COLUMN "capacity" INTEGER;
