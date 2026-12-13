import { NextResponse } from "next/server";
import { getPublicMenu } from "@/lib/catalog";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const menu = await getPublicMenu((await params).slug);
  return menu ? NextResponse.json(menu) : NextResponse.json({ error: "Café not found." }, { status: 404 });
}
