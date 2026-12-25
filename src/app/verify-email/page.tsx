import { VerifyEmailForm } from "@/app/identity/token-form";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const query = await searchParams;
  const token = typeof query.token === "string" ? query.token : "";
  return <main className="wrap"><VerifyEmailForm token={token}/></main>;
}
