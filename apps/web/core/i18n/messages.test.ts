import { describe, it, expect } from "vitest";
import { DICTS, t } from "./messages";
import { LOCALES } from "./locales";

describe("i18n chrome parity (docs/09 §9 — CI-fails on gaps)", () => {
  it("every English chrome key has a Hindi counterpart and vice versa", () => {
    const enKeys = new Set(Object.keys(DICTS.en));
    const hiKeys = new Set(Object.keys(DICTS.hi));
    const missingHi = [...enKeys].filter((k) => !hiKeys.has(k));
    const missingEn = [...hiKeys].filter((k) => !enKeys.has(k));
    expect(missingHi, `keys missing in Hindi: ${missingHi.join(", ")}`).toEqual([]);
    expect(missingEn, `keys missing in English: ${missingEn.join(", ")}`).toEqual([]);
  });

  it("no empty translations in either locale", () => {
    for (const loc of LOCALES) {
      for (const [k, v] of Object.entries(DICTS[loc])) {
        expect(v.trim().length, `${loc}:${k} is empty`).toBeGreaterThan(0);
      }
    }
  });

  it("falls back to the key itself when missing", () => {
    expect(t("nonexistent.key", "en")).toBe("nonexistent.key");
  });

  it("fallback falls back to English when a locale lacks a key", () => {
    const dicts = DICTS as Record<string, Record<string, string>>;
    dicts.fr = { "nav.home": "Accueil" };
    expect(t("nav.projects", "fr" as "en")).toBe("Projects"); // en fallback
    expect(t("nav.home", "fr" as "en")).toBe("Accueil");
    delete dicts.fr;
  });
});
