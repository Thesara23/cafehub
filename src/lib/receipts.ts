import { Prisma, type PlatformRole } from "@prisma/client";
import { AuthorizationError, authorizationGuard } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { platformAdminService } from "@/lib/platform-admin/service";

export class ReceiptError extends Error {
  constructor(public readonly status: 400 | 403 | 404, message: string) { super(message); }
}

export function listCafeReceipts(cafeId: string) {
  return prisma.receipt.findMany({
    where: { cafeId },
    orderBy: { issuedAt: "desc" },
    take: 50,
    select: { receiptNumber: true, orderId: true, totalMinor: true, currency: true, issuedAt: true },
  });
}

export async function readReceipt(request: Request, actor: { id: string; platformRole: PlatformRole }, orderId: string, reason: string) {
  const receipt = await prisma.receipt.findUnique({ where: { orderId } });
  if (!receipt) throw new ReceiptError(404, "Receipt not found.");

  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { customerId: true } });
  if (order?.customerId !== actor.id) {
    if (actor.platformRole === "ADMIN") {
      const hasOverride = Boolean(await platformAdminService.requirePermission(actor.id, "orders.override"));
      const hasViewPermission = Boolean(await platformAdminService.requirePermission(actor.id, "orders.view_justified"));
      if (!hasOverride || !hasViewPermission) throw new ReceiptError(403, "PLATFORM_PERMISSION_REQUIRED");
      if (reason.trim().length < 10) throw new ReceiptError(400, "A reason of at least 10 characters is required.");
      await prisma.auditLog.create({ data: {
        actorId: actor.id,
        action: "RECEIPT_VIEWED",
        targetType: "Receipt",
        targetId: receipt.id,
        reason: reason.trim(),
        details: { orderId } satisfies Prisma.InputJsonValue,
      } });
    } else {
      try { await authorizationGuard(request, "cafe.receipts.read", receipt.cafeId); }
      catch (error) {
        if (error instanceof AuthorizationError) throw new ReceiptError(error.status === 404 ? 404 : 403, error.code);
        throw error;
      }
    }
  }

  const cafe = await prisma.cafe.findUnique({ where: { id: receipt.cafeId }, select: { name: true } });
  return { ...receipt, cafeName: cafe?.name ?? "" };
}
