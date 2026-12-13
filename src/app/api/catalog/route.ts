import { NextResponse } from "next/server";
import { discoverCafes } from "@/lib/catalog";

export async function GET(request: Request) {
  return NextResponse.json(await discoverCafes(Object.fromEntries(new URL(request.url).searchParams)));
}
