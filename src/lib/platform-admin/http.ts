import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/access";
import { PlatformAdminError } from "./service";

export function platformAdminHttpError(error: unknown) {
  if (error instanceof AuthorizationError) {
    const approvalCode = error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED";
    return NextResponse.json({ error: approvalCode ? error.code : "Platform permission required.", code: error.code }, { status: error.status });
  }
  if (!(error instanceof PlatformAdminError)) return null;
  const status = error.code === "USER_NOT_FOUND" ? 404 : error.code === "REPORT_ALREADY_DECIDED" ? 409 : error.code === "PRODUCTION_2FA_REQUIRED" ? 403 : 400;
  const message = error.code === "REASON_REQUIRED" ? "Enter a reason of at least 10 characters." : error.code === "PRODUCTION_2FA_REQUIRED" ? "Enable two-factor authentication before granting platform administration in production." : error.code === "USER_NOT_FOUND" ? "User not found." : error.code === "REPORT_ALREADY_DECIDED" ? "This report has already been reviewed." : error.code === "WEAK_PASSWORD" ? "Password must be 12 to 128 characters." : "The admin request is invalid.";
  return NextResponse.json({ error: message }, { status });
}
