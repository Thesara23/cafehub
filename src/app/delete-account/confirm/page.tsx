import { ConfirmAccountDeletionForm } from "./form";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ConfirmAccountDeletionPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const candidate = params.token;
  const hasValidToken = typeof candidate === "string" && /^[A-Za-z0-9_-]{43}$/.test(candidate);

  return <main className="wrap"><section className="formcard"><div className="eyebrow">Account privacy</div><h1>Confirm account deletion</h1>{hasValidToken ? <><p>This action anonymizes your account and signs out all devices.</p><ConfirmAccountDeletionForm /></> : <p className="notice error" role="alert">The confirmation link is invalid or expired.</p>}</section></main>;
}
