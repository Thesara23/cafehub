import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { requireMembership } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await params;
  try { await requireMembership(user.id, id, ["OWNER"]); }
  catch { return NextResponse.json({ error: "Owner access required." }, { status: 403 }); }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("action" in body) || typeof (body as { action?: unknown }).action !== "string") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const request = body as Record<string, unknown>;
  if (request.action === "profile") {
    const p = z.object({ description: z.string().max(2000), address: z.string().min(1).max(250), city: z.string().min(1).max(100), quiet: z.enum(["YES", "NO", "UNKNOWN"]), wifi: z.enum(["YES", "NO", "UNKNOWN"]), outdoorSeating: z.enum(["YES", "NO", "UNKNOWN"]), accessible: z.enum(["YES", "NO", "UNKNOWN"]) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Profile fields are invalid." }, { status: 400 });
    await prisma.cafe.update({ where: { id }, data: p.data });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "category") {
    const p = z.object({ categoryId: z.string(), name: z.string().trim().min(1).max(100) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Category fields are invalid." }, { status: 400 });
    const changed = await prisma.menuCategory.updateMany({ where: { id: p.data.categoryId, cafeId: id }, data: { name: p.data.name } });
    if (!changed.count) return NextResponse.json({ error: "Menu category not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "item") {
    const p = z.object({ itemId: z.string(), name: z.string().trim().min(1).max(120), description: z.string().max(1000), categoryId: z.string(), priceMinor: z.coerce.number().int().nonnegative(), available: z.union([z.literal("true"), z.literal("on"), z.undefined()]) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Item fields are invalid." }, { status: 400 });
    const category = await prisma.menuCategory.findFirst({ where: { id: p.data.categoryId, cafeId: id } });
    if (!category) return NextResponse.json({ error: "Menu category not found." }, { status: 404 });
    const changed = await prisma.menuItem.updateMany({ where: { id: p.data.itemId, cafeId: id }, data: { name: p.data.name, description: p.data.description, categoryId: category.id, priceMinor: p.data.priceMinor, available: p.data.available !== undefined } });
    if (!changed.count) return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "newItem") {
    const p = z.object({ categoryId: z.string(), name: z.string().trim().min(1).max(120), priceMinor: z.coerce.number().int().nonnegative() }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Menu item fields are invalid." }, { status: 400 });
    const category = await prisma.menuCategory.findFirst({ where: { id: p.data.categoryId, cafeId: id } });
    if (!category) return NextResponse.json({ error: "Menu category not found." }, { status: 404 });
    return NextResponse.json(await prisma.menuItem.create({ data: { cafeId: id, categoryId: category.id, name: p.data.name, priceMinor: p.data.priceMinor } }), { status: 201 });
  }
  if (request.action === "newCategory") {
    const p = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Category name is invalid." }, { status: 400 });
    return NextResponse.json(await prisma.menuCategory.create({ data: { cafeId: id, name: p.data.name } }), { status: 201 });
  }
  if (request.action === "newModifiers") {
    const p = z.object({ itemId: z.string(), name: z.string().trim().min(1).max(100), required: z.boolean(), maxSelect: z.coerce.number().int().min(1).max(20), options: z.array(z.object({ name: z.string().trim().min(1).max(100), priceDeltaMinor: z.coerce.number().int() })).min(1).max(20) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Modifier group details are invalid." }, { status: 400 });
    const item = await prisma.menuItem.findFirst({ where: { id: p.data.itemId, cafeId: id } });
    if (!item) return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    const group = await prisma.modifierGroup.create({ data: { itemId: item.id, name: p.data.name, required: p.data.required, minSelect: p.data.required ? 1 : 0, maxSelect: p.data.maxSelect, options: { create: p.data.options } } });
    return NextResponse.json(group, { status: 201 });
  }
  if (request.action === "option") {
    const p = z.object({ optionId: z.string(), name: z.string().trim().min(1).max(100), priceDeltaMinor: z.coerce.number().int(), available: z.union([z.literal("true"), z.literal("on"), z.undefined()]) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Modifier option fields are invalid." }, { status: 400 });
    const option = await prisma.modifierOption.findFirst({ where: { id: p.data.optionId }, include: { group: { include: { item: true } } } });
    if (!option || option.group.item.cafeId !== id) return NextResponse.json({ error: "Modifier option not found." }, { status: 404 });
    await prisma.modifierOption.update({ where: { id: option.id }, data: { name: p.data.name, priceDeltaMinor: p.data.priceDeltaMinor, available: p.data.available !== undefined } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown management action." }, { status: 400 });
}
