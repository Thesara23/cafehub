import { cookies } from "next/headers";
import { parseLocaleCookie } from "./index";

export async function getServerLocale() {
  const cookieStore = await cookies();
  return parseLocaleCookie(cookieStore.get("cafehub_lang")?.value);
}
