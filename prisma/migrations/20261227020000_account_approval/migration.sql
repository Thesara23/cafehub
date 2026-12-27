ALTER TYPE "PlatformPermissionCode" ADD VALUE IF NOT EXISTS 'applications.review';

CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "RequestedAccountRole" AS ENUM ('CUSTOMER', 'CAFE_OWNER');

ALTER TABLE "User"
ADD COLUMN "approvalStatus" "ApprovalStatus" NOT NULL DEFAULT 'APPROVED';

CREATE TABLE "AccountApplication" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestedRole" "RequestedAccountRole" NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AccountApplication_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AccountApplication_userId_key" ON "AccountApplication"("userId");
CREATE INDEX "AccountApplication_status_requestedRole_idx" ON "AccountApplication"("status", "requestedRole");

CREATE TABLE "PendingGoogleSignup" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerifiedAt" TIMESTAMP(3),
    "googleSubject" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PendingGoogleSignup_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PendingGoogleSignup_tokenHash_key" ON "PendingGoogleSignup"("tokenHash");
CREATE INDEX "PendingGoogleSignup_email_expiresAt_idx" ON "PendingGoogleSignup"("email", "expiresAt");
CREATE INDEX "PendingGoogleSignup_expiresAt_idx" ON "PendingGoogleSignup"("expiresAt");
