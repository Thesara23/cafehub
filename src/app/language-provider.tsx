"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { t as translate, type Locale, type MessageKey } from "@/lib/i18n";

type LanguageContextValue = { locale: Locale; setLocale: (locale: Locale) => void; t: (key: MessageKey) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);
const fallbackContext: LanguageContextValue = {
  locale: "en",
  setLocale: () => undefined,
  t: key => translate(key, "en"),
};

export function nextLocale(locale: Locale): Locale {
  return locale === "en" ? "fa" : "en";
}

export function languageSwitchPresentation(locale: Locale) {
  const next = nextLocale(locale);
  return {
    next,
    label: next === "fa" ? "فارسی" : "English",
    ariaLabel: translate(locale === "en" ? "language.switchToPersian" : "language.switchToEnglish", locale),
  };
}

export function htmlLocaleAttributes(locale: Locale) {
  return { lang: locale, dir: locale === "fa" ? "rtl" : "ltr" } as const;
}

export default function LanguageProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const router = useRouter();
  const [locale, setCurrentLocale] = useState(initialLocale);

  useEffect(() => {
    Object.assign(document.documentElement, htmlLocaleAttributes(locale));
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    const valid = next === "en" || next === "fa" ? next : "fa";
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `cafehub_lang=${valid}; Path=/; SameSite=Lax; Max-Age=31536000${secure}`;
    Object.assign(document.documentElement, htmlLocaleAttributes(valid));
    setCurrentLocale(valid);
    router.refresh();
  }, [router]);

  const t = useCallback((key: MessageKey) => translate(key, locale), [locale]);
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  return context ?? fallbackContext;
}

export function useOptionalLanguage() {
  return useContext(LanguageContext);
}

export function LanguageSwitch() {
  const { locale, setLocale } = useLanguage();
  return <LanguageSwitchButton locale={locale} onChange={setLocale} />;
}

export function LanguageSwitchButton({ locale, onChange }: { locale: Locale; onChange: (locale: Locale) => void }) {
  const presentation = languageSwitchPresentation(locale);
  return <button type="button" className="language-switch" aria-label={presentation.ariaLabel} onClick={() => onChange(presentation.next)}>{presentation.label}</button>;
}

export function useVisiblePolling(load: (signal: AbortSignal) => Promise<void>) {
  const refresh = useRef<() => Promise<void>>(undefined);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;

    function pause() {
      clearTimeout(timer);
      active?.abort();
      active = undefined;
    }

    async function run() {
      pause();
      if (document.hidden) return;
      const request = new AbortController();
      active = request;
      try {
        await load(request.signal);
      } finally {
        if (active === request) {
          active = undefined;
          timer = setTimeout(run, 5000);
        }
      }
    }

    refresh.current = run;
    document.addEventListener("visibilitychange", run);
    void run();
    return () => {
      pause();
      document.removeEventListener("visibilitychange", run);
      refresh.current = undefined;
    };
  }, [load]);

  return useCallback(async () => refresh.current?.(), []);
}
