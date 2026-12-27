ALTER TABLE "Cafe"
  ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN "pickupEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Order"
  ADD COLUMN "cartId" TEXT,
  ADD COLUMN "cartRevision" INTEGER,
  ADD COLUMN "requestFingerprint" TEXT;

ALTER TABLE "OrderLine"
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'IRR';

UPDATE "OrderLine" line
SET "currency" = ord."currency"
FROM "Order" ord
WHERE ord."id" = line."orderId";

CREATE TABLE "Cart" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "lines" JSONB NOT NULL,
  "checkedOutAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Cart_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CafeOpeningHour" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "dayOfWeek" INTEGER NOT NULL,
  "openMinute" INTEGER NOT NULL,
  "closeMinute" INTEGER NOT NULL,
  CONSTRAINT "CafeOpeningHour_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CafeClosure" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "CafeClosure_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payment" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
  "method" "PaymentMethod" NOT NULL DEFAULT 'PAY_AT_PICKUP',
  "settledById" TEXT,
  "settledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Payment" ("id", "orderId", "amountMinor", "currency", "status", "method", "settledById", "settledAt")
SELECT
  md5('cafehub-payment:' || o."id"),
  o."id",
  o."totalMinor",
  o."currency",
  o."paymentStatus",
  o."paymentMethod",
  CASE WHEN o."paymentStatus" = 'SETTLED' THEN settlement."actorId" ELSE NULL END,
  CASE WHEN o."paymentStatus" = 'SETTLED' THEN settlement."createdAt" ELSE NULL END
FROM "Order" o
LEFT JOIN LATERAL (
  SELECT e."actorId", e."createdAt"
  FROM "OrderEvent" e
  WHERE e."orderId" = o."id" AND e."action" = 'PAYMENT_SETTLED'
  ORDER BY e."createdAt" DESC
  LIMIT 1
) settlement ON true;

CREATE UNIQUE INDEX "Cart_userId_key" ON "Cart"("userId");
CREATE INDEX "Cart_cafeId_updatedAt_idx" ON "Cart"("cafeId", "updatedAt");
CREATE UNIQUE INDEX "CafeOpeningHour_cafeId_dayOfWeek_key" ON "CafeOpeningHour"("cafeId", "dayOfWeek");
CREATE INDEX "CafeClosure_cafeId_startsAt_endsAt_idx" ON "CafeClosure"("cafeId", "startsAt", "endsAt");
CREATE UNIQUE INDEX "Payment_orderId_key" ON "Payment"("orderId");
CREATE INDEX "Payment_settledById_settledAt_idx" ON "Payment"("settledById", "settledAt");
CREATE UNIQUE INDEX "Order_cartId_cartRevision_key" ON "Order"("cartId", "cartRevision");

ALTER TABLE "Cart" ADD CONSTRAINT "Cart_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_cafeId_fkey"
  FOREIGN KEY ("cafeId") REFERENCES "Cafe"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CafeOpeningHour" ADD CONSTRAINT "CafeOpeningHour_cafeId_fkey"
  FOREIGN KEY ("cafeId") REFERENCES "Cafe"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CafeClosure" ADD CONSTRAINT "CafeClosure_cafeId_fkey"
  FOREIGN KEY ("cafeId") REFERENCES "Cafe"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Order" ADD CONSTRAINT "Order_cartId_fkey"
  FOREIGN KEY ("cartId") REFERENCES "Cart"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_settledById_fkey"
  FOREIGN KEY ("settledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
