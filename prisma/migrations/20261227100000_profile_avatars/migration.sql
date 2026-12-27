CREATE TABLE "Avatar" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Avatar_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Avatar_userId_key" ON "Avatar"("userId");
CREATE UNIQUE INDEX "Avatar_storageKey_key" ON "Avatar"("storageKey");
CREATE INDEX "Avatar_userId_idx" ON "Avatar"("userId");
ALTER TABLE "Avatar" ADD CONSTRAINT "Avatar_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
