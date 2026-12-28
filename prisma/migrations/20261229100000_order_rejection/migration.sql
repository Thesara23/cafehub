ALTER TYPE "PlatformPermissionCode" ADD VALUE 'orders.override';

CREATE TYPE "OrderRejectionCode" AS ENUM ('OUT_OF_ITEM', 'CAFE_CLOSED', 'OTHER');

ALTER TABLE "Order"
  ADD COLUMN "rejectionCode" "OrderRejectionCode",
  ADD COLUMN "rejectionNote" TEXT,
  ADD COLUMN "rejectedById" TEXT,
  ADD COLUMN "rejectedAt" TIMESTAMP(3);

CREATE INDEX "Order_rejectedById_idx" ON "Order"("rejectedById");

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_rejectedById_fkey"
  FOREIGN KEY ("rejectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- OrderEvent.actorId can be the literal system actor as well as a user id.
ALTER TABLE "OrderEvent" DROP CONSTRAINT "OrderEvent_actorId_fkey";
