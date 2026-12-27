import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import * as ts from "typescript";
import { parseLocaleCookie, t } from "./i18n";
import { htmlLocaleAttributes, languageSwitchPresentation, LanguageSwitchButton, nextLocale } from "../app/language-provider";

describe("shared locale support", () => {
  it("returns only the requested language and falls back to Persian for unknown locales", () => {
    expect(t("nav.discover", "en")).toBe("Discover");
    expect(t("nav.discover", "fa")).toBe("کافه‌ها");
    expect(t("nav.discover", "xx")).toBe("کافه‌ها");
  });

  it("accepts only English and Persian cookie values", () => {
    expect(parseLocaleCookie("en")).toBe("en");
    expect(parseLocaleCookie("fa")).toBe("fa");
    expect(parseLocaleCookie("cafehub_lang=en; other=value")).toBe("en");
    expect(parseLocaleCookie("cafehub_lang=fr")).toBe("fa");
    expect(parseLocaleCookie(undefined)).toBe("fa");
  });

  it("switches its label and root direction with the selected locale", () => {
    let selected: "en" | "fa" = "en";
    expect(languageSwitchPresentation("en").label).toBe("فارسی");
    const initial = LanguageSwitchButton({ locale: selected, onChange: next => { selected = next; } }) as ReactElement<{ onClick: () => void }>;
    initial.props.onClick();
    expect(selected).toBe("fa");
    const markup = renderToStaticMarkup(createElement("html", htmlLocaleAttributes(selected), createElement(LanguageSwitchButton, { locale: selected, onChange: () => undefined })));
    expect(markup).toContain('<html lang="fa" dir="rtl">');
    expect(markup).toContain('aria-label="تغییر زبان به انگلیسی"');
    expect(markup).toContain(">English</button>");
  });

  it("keeps each UI string in one language", () => {
    const root = path.resolve(process.cwd(), "src");
    const files: string[] = [];
    const visit = (directory: string) => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) visit(full);
        else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")) files.push(full);
      }
    };
    visit(root);
    const mixed: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
      const inspect = (node: ts.Node) => {
        const value = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node) ? node.text.trim() : "";
        if (value && !/https?:\/\//i.test(value) && /[A-Za-z]/.test(value) && /[\u0600-\u06FF]/.test(value)) {
          const position = tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
          mixed.push(`${path.relative(root, file)}:${position}`);
        }
        ts.forEachChild(node, inspect);
      };
      inspect(tree);
    }
    expect(mixed).toEqual([]);
  });
});
