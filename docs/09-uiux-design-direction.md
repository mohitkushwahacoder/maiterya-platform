# 09 — UI/UX Guidelines and Design System Direction

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `04-non-functional-requirements.md` (accessibility/performance targets), `08-sitemap-navigation.md` (IA)

---

## 1. Design philosophy

1. **Trust-first.** An NGO site is judged in seconds: clarity, evidence, restraint. No dark patterns, no urgency theatrics, no donation-guilt framing. Trust signals (verified metrics, registration disclosures, policies) are structural, not decorative.
2. **Mobile-first, low-bandwidth-first.** Median traffic will be Android on cellular. Design at 360px first; test on throttled 3G/4G; keep JS weight low.
3. **Calm, not loud.** Climate and child-rights content must feel safe and steady — especially pages a frightened young person might open. Help affordances are prominent but never alarming.
4. **Bilingual parity is a design constraint, not an afterthought.** Hindi strings run ~15–25% longer; layouts must tolerate text expansion without truncation or overflow.
5. **Accessibility as baseline.** WCAG 2.2 AA is the floor, not a goal (see NFR-ACC).

## 2. Brand direction (to be confirmed with MAITERYA)

No brand assets were supplied — this is a **direction, not a final identity** (flagged as assumption A2 in `02-prd.md`):

- **Palette (proposal):** earth-green primary (`#2E7D4F`-class) for Climate Action identity; warm terracotta/amber secondary for Child Rights; deep ink for text on warm-white background. Semantic colours reserved strictly for status (success/warning/danger); the two mission colours never double as status colours.
- **Typography:** a humanist sans for UI/headings that covers Devanagari robustly (e.g. Noto Sans / Noto Sans Devanagari pairing; or Inter + Noto Sans Devanagari). Reading sizes ≥ 16px body on mobile; line-height 1.6 for Devanagari legibility.
- **Imagery:** real field photography over stock; children depicted only with valid consent records (`06` §3.5); alt text mandatory; no gratuitous hero motion.
- **Tone of voice:** plain language, upper-primary reading level for awareness content (NFR-ACC-007); bilingual terminology glossary maintained so key terms translate consistently.

## 3. Layout system

- **Grid:** 12-col desktop (max-width 1200px), 4-col tablet, 1-col mobile; generous whitespace; container-based sections.
- **Breakpoints:** 360 / 768 / 1024 / 1440. All layouts work at 360px width without horizontal scroll (hard rule; automated check in CI).
- **Density:** public site comfortable; admin console compact-but-scannable (tables paginated at ≤ 50 rows, sticky headers).
- **Components-first:** pages compose from a small library of primitives; no one-off page layouts.

## 4. Design system structure

```text
design-system/
├── tokens/         colour, type, spacing, radius, shadow, motion, breakpoints
├── primitives/     Button, Input, Select, Field, Card, Badge, Chip, Dialog,
│                   Table, Tabs, Accordion, Alert, Toast, Progress, Avatar,
│                   Breadcrumb, Pagination, Empty-state, Skeleton
├── patterns/       Hero, MetricTile, CTA-band, FormSection, ListFilter,
│                   Timeline (updates), MediaGrid (consent-aware), Stepper
└── page-blocks/    Header, Footer, LanguageSwitcher, MissionCard, EventRow
```

Implementation: Tailwind CSS + accessible headless component primitives (Radix-class or equivalent) so behaviour/a11y comes from battle-tested primitives rather than bespoke JS. Tokens as CSS variables published from a single source; admin reuses the same tokens with a density modifier.

## 5. Core component conventions

- **Buttons:** primary (mission green), secondary (outline), tertiary (text); loading states; minimum 44px touch target; verb-first labels ("Register", "Donate", "Submit report" — bilingual).
- **Forms:** labels always visible (no placeholder-as-label); inline validation after blur; error text associated via `aria-describedby`; grouped sections with progress indication on long forms (volunteer application); required-field marking consistent; consent checkboxes unchecked-by-default and never bundled.
- **Tables:** sortable columns where useful, sticky header, row-level actions right-aligned; empty states with next-step guidance.
- **Status system (universal vocabulary):**

| Status | Meaning | Treatment |
|---|---|---|
| Draft | not public | neutral gray chip |
| In review | awaiting approval | indigo outline |
| Approved / Verified | passed review | green |
| Published / Active | live publicly | solid mission colour |
| Returned / Needs info | action needed by author | amber |
| Paused / Inactive | temporarily off | gray |
| Completed / Closed | finished | deep gray + check |
| Archived | preserved history | muted with archive icon |
| Rejected / Declined | did not pass | red outline (never shaming in user-facing copy) |

- **Impact tile:** value + unit prominent, verified badge, definition popover, period label, corrections footnote — identical anatomy everywhere (home strip and dashboard).
- **Media consent states in pickers:** library shows consent status; public-attach actions disabled for unconsented child-identifiable assets with explanatory tooltip.

## 6. Motion and imagery

- Motion limited to functional feedback (button states, accordions, skeleton→content); respect `prefers-reduced-motion`.
- No autoplaying video/audio anywhere; images lazy-loaded with intrinsic-dimension placeholders to prevent layout shift; hero imagery optimised to AVIF/WebP with JPEG fallback.

## 7. Forms UX (critical surfaces)

- Volunteer application, event registration, concern report, enquiry forms: mobile single-column, field grouping, autosave for authenticated contexts, plain-language help text, success screens with what-happens-next and expected timelines.
- Never ask for data the flow does not need (data minimisation is UX, see NFR-PRV-001).
- Donations page (pre-gate): honest status ("online giving is being set up; contact us / bank transfer") — never a fake checkout.

## 8. Admin console UX direction

- Dense-but-calm: consistent list pages (filter → table → detail drawer), keyboard shortcuts for reviewers (approve/return with comment in queue contexts), confirmation for destructive/lifecycle actions with comment required on reversals.
- **Danger-zone patterns:** role grant, publication, donation-gate toggle, safeguarding records — all use explicit confirmations + audit trail awareness (UI states "this action will be logged").
- Accessibility in admin: same AA floor; tables scannable with screen readers (caption + scope attributes).

## 9. Language and locale UX

- Language switcher persistent in header; choice remembered per-account (post-login) and via cookie (pre-login, consent-neutral).
- Bilingual parity checks in CI: missing HI chrome strings fail the build; content fallback states designed (translation-in-progress notice pattern).
- Indian English conventions: ₹ formatting with Indian digit grouping (1,00,000), dd MMM yyyy dates, IST timezone displayed where timestamps appear.

## 10. Content templates (editor-facing)

- Article template: title, deck, hero, body, tags, CTA block, related items, reviewer metadata (safety-critical categories show a mandatory reviewer field in the template).
- Project/campaign/event templates follow the anatomy in `08` §4 so editors cannot create broken structures.
- Resource template: downloadable, version, audience level, language pair, license note (CC-BY-NC default for MAITERYA-produced material — to be confirmed).

## 11. Quality gates for UI

1. 360px no-horizontal-scroll automated check on every public template.
2. axe-core automated scan (zero critical) on public templates + key admin pages, in CI.
3. Bilingual chrome completeness (missing-string check).
4. Lighthouse budgets: performance ≥ 85 mobile on public templates (target band for 4G).
5. Manual keyboard walkthroughs of critical journeys each release (checklist in `18-testing-strategy.md`).
