import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizationGuard, AuthorizationError, lockMembership } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let actor: { id: string };
  try { ({ actor } = await authorizationGuard(req, "cafe.manage", id)); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code === "APPROVAL_PENDING" || error.code === "APPROVAL_REJECTED" ? error.code : error.status === 401 ? "Sign in required." : "Café management access required.", code: error.code }, { status: error.status });
    throw error;
  }
  try { return await prisma.$transaction(async tx => {
  await lockMembership(tx, actor.id, id, ["OWNER", "MANAGER"]);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("action" in body) || typeof (body as { action?: unknown }).action !== "string") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const request = body as Record<string, unknown>;
  if (request.action === "pickupSettings") {
    const p = z.object({ timezone: z.string().min(1).max(100), pickupEnabled: z.boolean() }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Pickup settings are invalid." }, { status: 400 });
    try { new Intl.DateTimeFormat("en-US", { timeZone: p.data.timezone }); }
    catch { return NextResponse.json({ error: "Choose a valid café timezone." }, { status: 400 }); }
    await tx.cafe.update({ where: { id }, data: p.data });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "daySchedule") {
    const p = z.object({ dayOfWeek: z.number().int().min(0).max(6), closed: z.boolean(), openMinute: z.number().int().min(0).max(1439).optional(), closeMinute: z.number().int().min(1).max(1440).optional() }).safeParse(request);
    if (!p.success || (!p.data.closed && (p.data.openMinute === undefined || p.data.closeMinute === undefined || p.data.openMinute === p.data.closeMinute))) return NextResponse.json({ error: "Pickup hours are invalid." }, { status: 400 });
    if (p.data.closed) await tx.cafeOpeningHour.deleteMany({ where: { cafeId: id, dayOfWeek: p.data.dayOfWeek } });
    else await tx.cafeOpeningHour.upsert({
      where: { cafeId_dayOfWeek: { cafeId: id, dayOfWeek: p.data.dayOfWeek } },
      update: { openMinute: p.data.openMinute!, closeMinute: p.data.closeMinute! },
      create: { cafeId: id, dayOfWeek: p.data.dayOfWeek, openMinute: p.data.openMinute!, closeMinute: p.data.closeMinute! },
    });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "closure") {
    const p = z.object({ startsAt: z.string().datetime(), endsAt: z.string().datetime(), reason: z.string().max(200).default("") }).safeParse(request);
    if (!p.success || new Date(p.data.endsAt) <= new Date(p.data.startsAt)) return NextResponse.json({ error: "Closure times are invalid." }, { status: 400 });
    return NextResponse.json(await tx.cafeClosure.create({ data: { cafeId: id, startsAt: new Date(p.data.startsAt), endsAt: new Date(p.data.endsAt), reason: p.data.reason } }), { status: 201 });
  }
  if (request.action === "removeClosure") {
    const p = z.object({ closureId: z.string().min(1) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Closure is invalid." }, { status: 400 });
    const removed = await tx.cafeClosure.deleteMany({ where: { id: p.data.closureId, cafeId: id } });
    return removed.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Closure not found." }, { status: 404 });
  }
  if (request.action === "profile") {
    const p = z.object({ description: z.string().max(2000), address: z.string().min(1).max(250), city: z.string().min(1).max(100), quiet: z.enum(["YES", "NO", "UNKNOWN"]), wifi: z.enum(["YES", "NO", "UNKNOWN"]), outdoorSeating: z.enum(["YES", "NO", "UNKNOWN"]), accessible: z.enum(["YES", "NO", "UNKNOWN"]) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Profile fields are invalid." }, { status: 400 });
    await tx.cafe.update({ where: { id }, data: p.data });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "category") {
    const p = z.object({ categoryId: z.string(), name: z.string().trim().min(1).max(100) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Category fields are invalid." }, { status: 400 });
    const changed = await tx.menuCategory.updateMany({ where: { id: p.data.categoryId, cafeId: id }, data: { name: p.data.name } });
    if (!changed.count) return NextResponse.json({ error: "Menu category not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "item") {
    const p = z.object({ itemId: z.string(), name: z.string().trim().min(1).max(120), description: z.string().max(1000), categoryId: z.string(), priceMinor: z.coerce.number().int().min(0).max(2_147_483_647), currency: z.string().regex(/^[A-Z]{3}$/), available: z.union([z.literal("true"), z.literal("on"), z.undefined()]) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Item fields are invalid." }, { status: 400 });
    const category = await tx.menuCategory.findFirst({ where: { id: p.data.categoryId, cafeId: id } });
    if (!category) return NextResponse.json({ error: "Menu category not found." }, { status: 404 });
    const changed = await tx.menuItem.updateMany({ where: { id: p.data.itemId, cafeId: id }, data: { name: p.data.name, description: p.data.description, categoryId: category.id, priceMinor: p.data.priceMinor, currency: p.data.currency, available: p.data.available !== undefined } });
    if (!changed.count) return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (request.action === "newItem") {
    const p = z.object({ categoryId: z.string(), name: z.string().trim().min(1).max(120), priceMinor: z.coerce.number().int().min(0).max(2_147_483_647), currency: z.string().regex(/^[A-Z]{3}$/).default("IRR") }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Menu item fields are invalid." }, { status: 400 });
    const category = await tx.menuCategory.findFirst({ where: { id: p.data.categoryId, cafeId: id } });
    if (!category) return NextResponse.json({ error: "Menu category not found." }, { status: 404 });
    return NextResponse.json(await tx.menuItem.create({ data: { cafeId: id, categoryId: category.id, name: p.data.name, priceMinor: p.data.priceMinor, currency: p.data.currency } }), { status: 201 });
  }
  if (request.action === "newCategory") {
    const p = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Category name is invalid." }, { status: 400 });
    return NextResponse.json(await tx.menuCategory.create({ data: { cafeId: id, name: p.data.name } }), { status: 201 });
  }
  if (request.action === "newModifiers") {
    const p = z.object({ itemId: z.string(), name: z.string().trim().min(1).max(100), required: z.boolean(), maxSelect: z.coerce.number().int().min(1).max(20), options: z.array(z.object({ name: z.string().trim().min(1).max(100), priceDeltaMinor: z.coerce.number().int().min(-2_147_483_647).max(2_147_483_647) })).min(1).max(20) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Modifier group details are invalid." }, { status: 400 });
    const item = await tx.menuItem.findFirst({ where: { id: p.data.itemId, cafeId: id } });
    if (!item) return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    const group = await tx.modifierGroup.create({ data: { itemId: item.id, name: p.data.name, required: p.data.required, minSelect: p.data.required ? 1 : 0, maxSelect: p.data.maxSelect, options: { create: p.data.options } } });
    return NextResponse.json(group, { status: 201 });
  }
  if (request.action === "option") {
    const p = z.object({ optionId: z.string(), name: z.string().trim().min(1).max(100), priceDeltaMinor: z.coerce.number().int().min(-2_147_483_647).max(2_147_483_647), available: z.union([z.literal("true"), z.literal("on"), z.undefined()]) }).safeParse(request);
    if (!p.success) return NextResponse.json({ error: "Modifier option fields are invalid." }, { status: 400 });
    const option = await tx.modifierOption.findFirst({ where: { id: p.data.optionId }, include: { group: { include: { item: true } } } });
    if (!option || option.group.item.cafeId !== id) return NextResponse.json({ error: "Modifier option not found." }, { status: 404 });
    await tx.modifierOption.update({ where: { id: option.id }, data: { name: p.data.name, priceDeltaMinor: p.data.priceDeltaMinor, available: p.data.available !== undefined } });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown management action." }, { status: 400 });
  }); } catch (error) {
    if (error instanceof Error && error.message === "FORBIDDEN") return NextResponse.json({ error: "Café management access required." }, { status: 404 });
    throw error;
  }
}
