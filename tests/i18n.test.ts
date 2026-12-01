import { afterEach, describe, expect, it } from "vitest";
import { locale, messages, setLocale, t, type MessageKey } from "@/i18n";

const keys = Object.keys(messages.zh) as MessageKey[];
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("i18n dictionaries", () => {
  it("has the same keys in both languages", () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.zh).sort());
  });

  it("uses the same placeholders in both languages", () => {
    for (const key of keys) {
      expect(placeholders(messages.en[key]), key).toEqual(placeholders(messages.zh[key]));
    }
  });

  it("has no empty or untranslated English entries", () => {
    for (const key of keys) {
      expect(messages.en[key].length, key).toBeGreaterThan(0);
      expect(/[一-鿿]/.test(messages.en[key]), `${key} still contains Chinese`).toBe(false);
    }
  });
});

describe("t()", () => {
  afterEach(() => setLocale("zh"));

  it("follows the current locale", () => {
    setLocale("zh");
    expect(t("sidebar.outline")).toBe("大纲");
    setLocale("en");
    expect(t("sidebar.outline")).toBe("Outline");
    expect(locale.value).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("fills in placeholders and leaves unknown ones untouched", () => {
    setLocale("en");
    expect(t("status.position", { line: 3, col: 14 })).toBe("Ln 3, Col 14");
    expect(t("doc.untitled", { n: 2 })).toBe("Untitled-2");
    expect(t("status.position", { line: 3 })).toBe("Ln 3, Col {col}");
  });
});
