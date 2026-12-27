import { messages, type MessageKey } from "./messages";

export type Locale = "en" | "fa";
export { messages, type MessageKey } from "./messages";

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "fa";
}

export function parseLocaleCookie(value: unknown): Locale {
  if (isLocale(value)) return value;
  if (typeof value !== "string") return "fa";
  const match = /(?:^|;\s*)cafehub_lang=(en|fa)(?:;|$)/.exec(value);
  return match && isLocale(match[1]) ? match[1] : "fa";
}

export function t(key: MessageKey, locale: Locale | string = "fa"): string {
  return messages[key][isLocale(locale) ? locale : "fa"];
}

export function formatMessage(key: MessageKey, locale: Locale, values: Record<string, string | number>): string {
  let result = t(key, locale);
  for (const [index, [name, value]] of Object.entries(values).entries()) {
    result = result.replace(locale === "fa" ? `%${index + 1}` : `{${name}}`, String(value));
  }
  return result;
}
