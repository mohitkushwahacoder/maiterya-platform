export const LOCALES = ["en", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** locale routing: default EN has no prefix; HI uses /hi/... (docs/08 §1) */
export function localeFromPath(pathname: string): Locale {
  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0] as Locale | undefined;
  return first === "hi" ? "hi" : "en";
}

export function localePath(locale: Locale, path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (locale === "en") return p === "/" ? "/" : p;
  return p === "/" ? "/hi" : `/hi${p}`;
}
