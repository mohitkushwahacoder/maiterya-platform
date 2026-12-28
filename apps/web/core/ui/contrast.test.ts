import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

/* ── Accessibility floor, enforced in CI (docs/04 NFR-ACC-001/002, docs/17 R4
   close-out: "accessibility audit" — the automatable half). Reads the real
   stylesheet so token edits that break WCAG contrast fail the build, and
   guards the focus-visible / target-size / underline rules the audit found
   missing before the R4 pass. ── */

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");

/* oklch -> sRGB (values clamped to gamut like browsers render them) */
function oklchToSrgb(L: number, C: number, Hdeg: number): [number, number, number] {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638531728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const r = clamp(4.0767416621 * l - 3.3079831341 * m + 0.2309699292 * s);
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413994336 * s);
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return [r, g, bl];
}

function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const white: [number, number, number] = [1, 1, 1];

/* extract oklch tokens from the @theme block */
const tokens: Record<string, [number, number, number]> = {};
for (const m of css.matchAll(/--color-([a-z0-9-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/g)) {
  const [, name, L, C, H] = m;
  if (!name || !L || !C || !H) continue;
  tokens[name] = oklchToSrgb(Number(L), Number(C), Number(H));
}
function token(name: string): [number, number, number] {
  const t = tokens[name];
  if (!t) throw new Error(`token --color-${name} not found in globals.css`);
  return t;
}

describe("design token contrast (WCAG 1.4.3/1.4.11, R4 a11y floor)", () => {
  it("status chips keep >= 4.5:1 with their white text", () => {
    for (const name of ["status-ok", "status-warn", "status-danger", "status-neutral"]) {
      const ratio = contrast(token(name), white);
      expect(ratio, `--color-${name} vs white`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("body and secondary text keep >= 4.5:1 on the page background", () => {
    const bg = token("warmwhite");
    for (const name of ["ink", "muted"]) {
      const ratio = contrast(token(name), bg);
      expect(ratio, `--color-${name} on warmwhite`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("primary/secondary accents keep >= 3:1 on the page background (large text/UI)", () => {
    const bg = token("warmwhite");
    for (const name of ["earth", "terra"]) {
      const ratio = contrast(token(name), bg);
      expect(ratio, `--color-${name} on warmwhite`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("a11y-critical CSS rules survive edits (found missing pre-R4 audit)", () => {
  it("keyboard focus ring is defined via :focus-visible with a >= 2px outline", () => {
    expect(css).toMatch(/:focus-visible\s*{[^}]*outline:\s*(\d+(?:\.\d+)?)px/);
    const width = Number(css.match(/:focus-visible\s*{[^}]*outline:\s*(\d+(?:\.\d+)?)px/)?.[1]);
    expect(width).toBeGreaterThanOrEqual(2);
  });

  it("skip link becomes visible on focus (not just repositioned)", () => {
    expect(css).toMatch(/\.skip-link:focus\s*{/);
  });

  it("inline sentence links are underlined, not colour-only (WCAG 1.4.1)", () => {
    expect(css).toMatch(/\.footer-bottom a\s*{[^}]*text-decoration:\s*underline/);
    expect(css).toMatch(/\.breadcrumb a\s*{[^}]*text-decoration:\s*underline/);
  });

  it("checkbox/radio targets are at least 24x24 (WCAG 2.5.8)", () => {
    const cb = css.match(/input\[type="checkbox"\][^}]*}/)?.[0] ?? "";
    expect(cb, "global checkbox rule").toContain("1.5rem");
  });

  it("nav and footer link targets are at least 24px tall (WCAG 2.5.8)", () => {
    const nav = css.match(/\.nav-primary a\s*{[^}]*}/)?.[0] ?? "";
    const footer = css.match(/\.footer-grid a\s*{[^}]*}/)?.[0] ?? "";
    expect(nav).toMatch(/min-height:\s*24px/);
    expect(footer).toMatch(/min-height:\s*24px/);
  });
});
