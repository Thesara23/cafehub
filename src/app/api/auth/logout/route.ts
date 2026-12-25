import { NextResponse } from "next/server";
import { clearSession } from "@/lib/auth";
export async function POST(request: Request) { await clearSession(request); return NextResponse.json({ ok: true }); }
