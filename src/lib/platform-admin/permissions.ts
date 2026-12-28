import { PlatformPermissionCode } from "@prisma/client";

export const platformPermissionCodes = {
  "users.manage": PlatformPermissionCode.USERS_MANAGE,
  "applications.review": PlatformPermissionCode.APPLICATIONS_REVIEW,
  "cafes.verify": PlatformPermissionCode.CAFES_VERIFY,
  "moderation.review": PlatformPermissionCode.MODERATION_REVIEW,
  "audit.view": PlatformPermissionCode.AUDIT_VIEW,
  "settings.manage": PlatformPermissionCode.SETTINGS_MANAGE,
  "orders.view_justified": PlatformPermissionCode.ORDERS_VIEW_JUSTIFIED,
  "orders.override": PlatformPermissionCode.ORDERS_OVERRIDE,
  "messages.view_justified": PlatformPermissionCode.MESSAGES_VIEW_JUSTIFIED,
} as const;

export type PlatformPermission = keyof typeof platformPermissionCodes;
export const allPlatformPermissions = (Object.keys(platformPermissionCodes) as PlatformPermission[]).filter(permission => permission !== "settings.manage" && permission !== "orders.override");
