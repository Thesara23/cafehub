import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import SignOut from "../sign-out";

export default async function Account() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <main className="wrap"><h1>Your account</h1><section className="panel"><h2>{user.name}</h2><p>{user.email}</p><SignOut /></section></main>;
}
