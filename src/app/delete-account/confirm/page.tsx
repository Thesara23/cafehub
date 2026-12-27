import { ConfirmAccountDeletionForm } from "./form";
import { getServerLocale } from "@/lib/i18n/server";
import { t } from "@/lib/i18n";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ConfirmAccountDeletionPage({ searchParams }: PageProps) {
  const locale = await getServerLocale();
  const params = await searchParams;
  const candidate = params.token;
  const hasValidToken = typeof candidate === "string" && /^[A-Za-z0-9_-]{43}$/.test(candidate);

  return <main className="wrap"><section className="formcard"><div className="eyebrow">{t("delete.accountPrivacy", locale)}</div><h1>{t("delete.confirm", locale)}</h1>{hasValidToken ? <><p>{t("delete.warning", locale)}</p><ConfirmAccountDeletionForm /></> : <p className="notice error" role="alert">{t("delete.invalid", locale)}</p>}</section></main>;
}
