import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import ProfileClient from "./profile-client";

export default async function ProfilePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.approvalStatus !== "APPROVED") redirect("/approval-status");
  return <main className="wrap"><ProfileClient /></main>;
}
