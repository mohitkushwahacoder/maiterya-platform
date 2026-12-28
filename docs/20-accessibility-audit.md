# 20 — R4 Accessibility Audit (WCAG 2.2 AA)

**Project:** MAITERYA Web Platform
**Document status:** Complete — v1.0
**Date:** 2026-12-28
**Related:** `04-non-functional-requirements.md` (NFR-ACC-001..005), `09-uiux-design-direction.md`, `18-testing-strategy.md`, `17-roadmap.md` (R4 close-out)

---

## 1. Scope and method

**Target:** WCAG 2.2 Level AA on the critical user journeys, per the R4 close-out item ("accessibility audit — manual WCAG 2.2 AA on critical journeys").

**Method (two layers):**

1. **Automated:** `scripts/a11y-audit.mjs` drives the production build (`next build && next start`) with headless Chromium and runs **axe-core 4.14** (tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`) on 24 journeys, plus four checks axe cannot do reliably:
   - **WCAG 2.5.8 target size:** every rendered interactive element measured; `< 24×24` flagged unless the WCAG *inline* exception applies (link flows inside a sentence);
   - **WCAG 2.4.11/2.4.7 focus visibility:** real `Tab` presses; the focused element's computed outline/box-shadow must be visible (programmatic focus does not trigger `:focus-visible`, so keyboard driving is required);
   - **Keyboard walk:** focus must move forward, never be lost or trapped (3-repeat detection; date inputs excluded — they legitimately consume two Tabs);
   - **Authenticated admin surfaces:** demo MFA login, then the field-report queue, finance console, translations queue and personal dashboard.
2. **Regression guard:** `apps/web/core/ui/contrast.test.ts` (8 tests, in `npm test`) parses `globals.css`, converts the OKLCH tokens to sRGB, and asserts WCAG contrast ratios plus the presence of the focus-visible / underline / target-size rules — so token edits that break the floor fail CI.

**Journey list (24):** home EN + HI, donate (pre-gate info page), refund policy, concern form, volunteer application, login, certificate verification (valid + invalid IDs), impact dashboard, contact, privacy notice, terms, programmes, project detail, events, knowledge search, child-rights get-help (highest-stakes page), about, safeguarding policy, admin field-report queue, admin finance console, admin translations, personal dashboard.

## 2. Findings and fixes (all resolved)

| # | Finding (journeys affected) | WCAG | Fix |
|---|---|---|---|
| 1 | Header brand accessible name did not include the visible Devanagari mark — voice-control users could not speak the visible label | 2.5.3 label-in-name | DOM text-node space added between mark and name so the rendered text and `aria-label` match exactly; header gap compensated (`.brand` gap 0.6→0.45rem) |
| 2 | Footer-bottom and breadcrumb links distinguishable by colour only | 1.4.1 use-of-colour | `text-decoration: underline` on `.footer-bottom a` and `.breadcrumb a` |
| 3 | Footer column headings `h3` skipped a level after pages whose deepest heading was `h1` | 1.3.1 heading order | Footer column titles changed `h3` → `h2`; finance console gate/reconciliation card headings likewise |
| 4 | Nav and footer link targets ~23.6px tall | 2.5.8 target size (2.2) | `min-height: 24px` + `inline-flex` centering on `.nav-primary a` and `.footer-grid a` |
| 5 | Consent/interest checkboxes rendered 13×13 (some at 100% width) | 2.5.8 target size | Global rule: checkboxes/radios fixed at `1.5rem × 1.5rem` (24×24), text-input sizing removed |
| 6 | `status-neutral` and `status-warn` chips 3.94:1 and 3.78:1 with their white text | 1.4.3 contrast | Tokens darkened (`oklch(0.60→0.52)` neutral, `oklch(0.68→0.55)` warn); now ≥ 4.5:1, enforced by CI test |

**Not defects (verified):** `:focus-visible` outline is defined and correct; the initial audit read it via programmatic focus, which never triggers `:focus-visible` — re-measured with real Tab presses, all interactive elements draw a ≥ 3px focus ring. Inline sentence links under 24px (e.g. "View project →" inside card prose) fall under the WCAG 2.5.8 *inline exception* and are excluded by the audit's measurement.

**Result: 24/24 journeys PASS** — zero axe violations at A/AA (incl. 2.2 rules), zero sub-24px standalone targets, keyboard focus visible throughout, no traps. Full machine-readable detail: `scripts/a11y-report.json`.

## 3. Manual WCAG 2.2 AA checklist (items automation cannot decide)

These remain human-verification items for a sighted reviewer with the staging site, as `18-testing-strategy.md` requires; each lists how to verify:

| Criterion | Item | How to verify |
|---|---|---|
| 1.4.4 resize | 200% zoom keeps all content usable | Browser zoom 200% on home/concern/volunteer/login; no loss, no 2-D scroll traps |
| 1.4.10 reflow | 320px viewport single-column, no horizontal scrolling | DevTools 360×640 (NFR-ACC-003 360px floor); check header collapses to the disclosure menu |
| 1.4.12 text spacing | Line/letter spacing overrides do not clip | Apply a text-spacing bookmarklet on forms and tables |
| 2.4.7 focus order | Sensible reading order equals focus order | Tab through concern form: email → category → description → consent → submit |
| 2.5.7 dragging | No drag-only interactions | None implemented (language switch and menus are links/buttons) — verify none is introduced |
| 2.5.8 target size | Inline-exception links leave ≥ 24px-equivalent spacing | Spot-check prose links have comfortable line spacing (1.7 line-height) |
| 3.2.6 consistent help | Help contact reachable from every page in the same position | Footer "Contact us" + /child-rights/get-help on every page — verify position stability |
| 3.3.7 redundant entry | No re-typed information in multi-step flows | Login second step only asks the code (email/password carried through) |
| 3.3.8 accessible auth | No cognitive function test | Login = email + password + 6-digit TOTP (copyable, not a puzzle); no CAPTCHAs present |
| 4.1.1 parsingstatus | Complete/valid markup | Covered by axe's parsing rules (passing) |

**Screen-reader spot-check (manual, once on staging):** NVDA or VoiceOver through the volunteer application and concern form — labels, required states, error messages (`role="alert"` present on form errors), the 1098/112 get-help page, and certificate verification.

## 4. Residual notes

1. The audit runs on the production build with the seeded demo data; content editors must keep alt text meaningful on future media (the media library's consent-tag rule already requires a description field at upload).
2. WCAG 2.5.8's *spacing exception* alternative was not relied on for standalone targets — they are sized to 24px outright, which is the sturdier choice.
3. axe's `label-content-name-mismatch` quirk with Devanagari + no-whitespace markup is resolved structurally (whitespace text node), not by suppressing the rule.
4. Re-run after any header/footer/token change: `node scripts/a11y-audit.mjs http://localhost:3100` (server must run with `DEMO_MODE=1` for the admin journeys). The contrast/token floor is already in `npm test`.
