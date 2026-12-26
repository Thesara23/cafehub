import { NextResponse } from "next/server";
import { googleOAuthConfig } from "@/lib/identity/google-oauth";
export async function GET() {
  const enabled = Boolean(googleOAuthConfig());
  return NextResponse.json({ enabled, reason: enabled ? null : "Google sign-in is not configured for this installation." }, { headers: { "Cache-Control": "no-store" } });
}
