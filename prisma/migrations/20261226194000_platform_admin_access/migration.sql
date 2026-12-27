CREATE TYPE "PlatformPermissionCode" AS ENUM (
  'users.manage',
  'cafes.verify',
  'moderation.review',
  'audit.view',
  'settings.manage',
  'orders.view_justified',
  'messages.view_justified'
);

CREATE TYPE "AuditOutcome" AS ENUM ('SUCCEEDED', 'REJECTED');

CREATE TYPE "ModerationReportStatus" AS ENUM ('OPEN', 'DISMISSED', 'HIDDEN', 'REMOVED');

ALTER TABLE "User"
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD COLUMN "suspensionReason" TEXT;

ALTER TABLE "Cafe"
  ADD COLUMN "suspendedAt" TIMESTAMP(3),
  ADD COLUMN "suspensionReason" TEXT;

CREATE TABLE "PlatformPermission" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "permission" "PlatformPermissionCode" NOT NULL,
  "grantedById" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "PlatformPermission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlatformPermission_userId_permission_key" ON "PlatformPermission"("userId", "permission");
CREATE INDEX "PlatformPermission_permission_revokedAt_idx" ON "PlatformPermission"("permission", "revokedAt");

ALTER TABLE "PlatformPermission"
  ADD CONSTRAINT "PlatformPermission_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "reason" TEXT NOT NULL DEFAULT '',
  "outcome" "AuditOutcome" NOT NULL DEFAULT 'SUCCEEDED',
  "details" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");
CREATE INDEX "AuditLog_targetType_targetId_createdAt_idx" ON "AuditLog"("targetType", "targetId", "createdAt");

CREATE TABLE "ModerationReport" (
  "id" TEXT NOT NULL,
  "reporterId" TEXT,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "ModerationReportStatus" NOT NULL DEFAULT 'OPEN',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "decisionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ModerationReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ModerationReport_status_createdAt_idx" ON "ModerationReport"("status", "createdAt");
CREATE INDEX "ModerationReport_targetType_targetId_idx" ON "ModerationReport"("targetType", "targetId");
