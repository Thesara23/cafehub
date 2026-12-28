import { currentUser } from "@/lib/auth";
import ReceiptViewer from "./receipt-viewer";

export default async function ReceiptPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const user = await currentUser();
  return <main className="wrap"><ReceiptViewer orderId={orderId} platformAdmin={user?.platformRole === "ADMIN"}/></main>;
}
