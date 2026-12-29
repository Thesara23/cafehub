import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthorizationError, authorizationGuard } from "@/lib/access";
import { listCafeReceipts } from "@/lib/receipts";
import { prisma } from "@/lib/prisma";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";

export default async function ReceiptsPage() {
  const locale = await getServerLocale();
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.approvalStatus !== "APPROVED") redirect("/approval-status");

  let memberships: { cafeId: string }[] = [];
  try {
    ({ memberships } = await authorizationGuard(undefined, "cafe.receipts.read"));
  } catch (error) {
    if (!(error instanceof AuthorizationError) || error.status !== 404) throw error;
  }

  const cafes = memberships.length
    ? await prisma.cafe.findMany({ where: { id: { in: memberships.map(membership => membership.cafeId) } }, select: { id: true, name: true } })
    : [];
  const cafeReceipts = await Promise.all(cafes.map(async cafe => ({ ...cafe, receipts: await listCafeReceipts(cafe.id) })));

  return <main className="wrap">
    <div className="pagehead"><h1>{t("receipt.list.title", locale)}</h1></div>
    {cafeReceipts.length === 0 || cafeReceipts.every(cafe => cafe.receipts.length === 0)
      ? <div className="empty">{t("receipt.list.empty", locale)}</div>
      : cafeReceipts.map(cafe => <section className="panel" key={cafe.id}>
          <div className="sectionhead"><h2>{cafe.name}</h2></div>
          {cafe.receipts.map(receipt => <div className="orderrow" key={receipt.orderId}>
            <div><strong>{receipt.receiptNumber}</strong><div className="small">{new Date(receipt.issuedAt).toLocaleString(locale)}</div></div>
            <div>{new Intl.NumberFormat(locale).format(receipt.totalMinor)} {receipt.currency}</div>
            <Link href={`/receipts/${receipt.orderId}`}>{t("receipt.view", locale)}</Link>
          </div>)}
        </section>)}
  </main>;
}
