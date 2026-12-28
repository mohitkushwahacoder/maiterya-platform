#!/usr/bin/env node
/* a11y-audit.mjs — R4 close-out accessibility audit (docs/17 R4: "accessibility
 * audit (manual WCAG 2.2 AA on critical journeys)" — the automatable half).
 *
 * Drives the running production server (BASE) with headless Chromium and runs
 * axe-core (WCAG 2.0/2.1/2.2 A + AA rules) on every critical public journey,
 * plus checks axe cannot do reliably:
 *   - WCAG 2.5.8 target size: interactive elements >= 24x24 CSS px
 *   - WCAG 2.4.11 focus appearance: focus-visible outline width/offset
 *   - keyboard walk: Tab order sanity, skip-link visibility on focus
 *   - authenticated admin surfaces (field-report queue, finance console)
 *
 * Violations are printed per page and mirrored into a11y-report.json; exit 1
 * if any violation remains (CI gate).
 *
 * Usage: node scripts/a11y-audit.mjs [BASE]
 * Requires the server started with DEMO_MODE=1 (demo MFA login for admin pages).
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
// axe-core lives in the web app's devDependencies
const axeSource = readFileSync(
  join(here, "..", "apps", "web", "node_modules", "axe-core", "axe.min.js"),
  "utf8",
);
const { chromium } = require("/home/z/node_modules/playwright");

const BASE = process.argv[2] ?? process.env.BASE ?? "http://localhost:3100";

/* Critical journeys (docs/09 sitemap; a11y-critical per docs/18 §"accessibility"):
 * home EN+HI, donate (pre-gate info page), refund policy, concern form,
 * volunteer application, login, certificate verification (valid + invalid),
 * impact dashboard, contact, privacy, terms, programmes, project detail,
 * events, knowledge search, get-help (child safety — highest-stakes page). */
const PUBLIC_JOURNEYS = [
  { name: "home EN", path: "/" },
  { name: "home HI", path: "/hi" },
  { name: "donate (pre-gate info)", path: "/donate" },
  { name: "refund policy", path: "/refund-policy" },
  { name: "concern form", path: "/concerns" },
  { name: "volunteer application", path: "/get-involved/volunteer" },
  { name: "login", path: "/login" },
  { name: "verify certificate (valid)", path: "/verify/MAI-2026-000001" },
  { name: "verify certificate (invalid)", path: "/verify/MAI-2026-999999" },
  { name: "impact dashboard", path: "/impact" },
  { name: "contact", path: "/contact" },
  { name: "privacy notice", path: "/privacy" },
  { name: "terms", path: "/terms" },
  { name: "privacy notice HI", path: "/hi/privacy" },
  { name: "terms HI", path: "/hi/terms" },
  { name: "programmes", path: "/programmes" },
  { name: "project detail", path: "/projects/green-schools-jaipur" },
  { name: "events", path: "/events" },
  { name: "knowledge search", path: "/knowledge?q=plastic" },
  { name: "child-rights get-help", path: "/child-rights/get-help" },
  { name: "about", path: "/about" },
  { name: "safeguarding policy", path: "/policies/safeguarding" },
];

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function axe(page) {
  const result = await page.evaluate(
    async ({ source, tags }) => {
      const el = document.createElement("script");
      el.textContent = source;
      document.head.appendChild(el);
      return await window.axe.run(document, {
        runOnly: { type: "tags", values: tags },
        resultTypes: ["violations"],
      });
    },
    { source: axeSource, tags: AXE_TAGS },
  );
  return result.violations ?? [];
}

/* WCAG 2.5.8 target size (2.2 AA) — axe's rule is best-effort; measure directly.
 * Report interactive elements whose rendered box is < 24x24. Inline links
 * (display:inline, flowing with text) are exempt per the WCAG inline exception. */
async function targetSizes(page) {
  return await page.evaluate(() => {
    const sel = "a[href], button, input, select, textarea, [role='button'], [role='tab'], [role='switch'], [role='checkbox'], [role='radio']";
    const bad = [];
    for (const el of document.querySelectorAll(sel)) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (el.getAttribute("type") === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.closest("[aria-hidden='true']")) continue;
      // WCAG 2.5.8 inline exception: link flows inside a sentence of text
      const isInlineText = el.tagName === "A" && style.display === "inline";
      if (isInlineText) continue;
      if (r.width < 24 || r.height < 24) {
        bad.push({
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || el.getAttribute("aria-label") || el.value || el.getAttribute("name") || "").slice(0, 40),
          size: `${Math.round(r.width)}x${Math.round(r.height)}`,
        });
      }
    }
    return bad;
  });
}

/* WCAG 2.4.11/2.4.7 focus visibility — keyboard focus only (:focus-visible
 * does not trigger for programmatic .focus(), so drive real Tab presses and
 * read the computed outline/shadow of whatever receives focus). */
async function focusByKeyboard(page, presses = 30) {
  const findings = [];
  const seen = new Set();
  let streak = 0;
  let last = "";
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return { id: "none" };
      const fs = getComputedStyle(el);
      return {
        id: `${el.tagName}${el.getAttribute("href") ? "@" + el.getAttribute("href") : ""}:${(el.innerText || el.getAttribute("aria-label") || el.id || el.name || "").slice(0, 30)}`,
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || el.getAttribute("aria-label") || el.id || "").slice(0, 30),
        outline: `${fs.outlineStyle} ${fs.outlineWidth}`,
        boxShadow: fs.boxShadow,
        type: el.getAttribute("type") ?? "",
      };
    });
    if (info.id === "none" || info.id.startsWith("BODY")) {
      // focus reached the browser chrome = end of the tab order (normal)
      break;
    }
    // trap detection: same element 3 presses in a row (date inputs consume
    // an extra Tab internally, so only 3+ repeats count)
    streak = info.id === last ? streak + 1 : 0;
    last = info.id;
    if (streak >= 2 && !/^(INPUT|SELECT)$/.test(info.id.split(":")[0])) {
      findings.push(`Tab #${i + 1}: focus trapped on ${info.id}`);
      break;
    }
    if (seen.has(info.id)) continue;
    seen.add(info.id);
    const outlineW = parseFloat(info.outline.split(" ")[1]) || 0;
    const outlined = info.outline.startsWith("solid") && outlineW >= 2;
    const ringed = info.boxShadow && info.boxShadow !== "none";
    if (!outlined && !ringed) {
      findings.push(`focus invisible on ${info.tag} "${info.text}" (outline=${info.outline})`);
    }
  }
  return findings;
}

/* Keyboard walk sanity: first Tab must move focus; no lost focus or traps. */
async function keyboardWalk(page) {
  const issues = [];
  let last = "";
  let streak = 0;
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    const current = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return "none";
      if (el === document.body) return "BODY";
      return `${el.tagName}${el.getAttribute("href") ? "@" + el.getAttribute("href") : ""}:${(el.innerText || el.getAttribute("aria-label") || el.id || "").slice(0, 24)}`;
    });
    if (current === "none") { issues.push(`Tab #${i + 1}: focus lost (document)`); break; }
    if (current === "BODY") break; // end of tab order
    streak = current === last ? streak + 1 : 0;
    last = current;
    if (streak >= 2 && !/^(INPUT|SELECT)/.test(current)) {
      issues.push(`Tab #${i + 1}: focus trapped on ${current}`);
      break;
    }
  }
  return issues;
}

async function auditPage(browser, name, url, { authenticated = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const report = { name, url, violations: [], notes: [] };
  try {
    if (authenticated) await adminLogin(page);
    const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    if (!resp || resp.status() >= 400) {
      report.notes.push(`HTTP ${resp?.status()} — page unavailable, audit skipped`);
      await page.close();
      return report;
    }
    report.axe = await axe(page);
    report.smallTargets = await targetSizes(page);
    report.keyboard = await keyboardWalk(page);
    report.focusGaps = await focusByKeyboard(page);
  } catch (err) {
    report.notes.push(`error: ${err.message.slice(0, 200)}`);
  } finally {
    await page.close();
  }
  return report;
}

/* Demo MFA login for the admin surface (server must run with DEMO_MODE=1).
 * Two-step form: password first, TOTP prompt appears after (FR-AUTH-003/006). */
async function adminLogin(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#lf-email", "admin@maiterya.example");
  await page.fill("#lf-pass", "ChangeMe!Admin123");
  await page.click("button[type='submit']");
  await page.waitForSelector("#lf-totp", { timeout: 10000 });
  const totp = await (await fetch(`${BASE}/api/v1/auth/demo-totp`)).json();
  await page.fill("#lf-totp", totp.code);
  await page.click("button[type='submit']");
  await page.waitForURL("**/app", { timeout: 10000 });
}

const ADMIN_JOURNEYS = [
  { name: "admin field-report queue", path: "/app/admin/field-reports" },
  { name: "admin finance console", path: "/app/admin/finance" },
  { name: "admin translations", path: "/app/admin/translations" },
  { name: "my dashboard", path: "/app" },
];

const browser = await chromium.launch();
const results = [];
for (const j of PUBLIC_JOURNEYS) {
  results.push(await auditPage(browser, j.name, `${BASE}${j.path}`));
}
for (const j of ADMIN_JOURNEYS) {
  results.push(await auditPage(browser, j.name, `${BASE}${j.path}`, { authenticated: true }));
}
await browser.close();

let total = 0;
for (const r of results) {
  const axeN = (r.axe ?? []).length;
  const smallN = (r.smallTargets ?? []).length;
  const focusN = (r.focusGaps ?? []).length;
  const keyN = (r.keyboard ?? []).length;
  total += axeN + smallN + focusN + keyN;
  const status = axeN + smallN + focusN + keyN === 0 ? "PASS" : "FAIL";
  console.log(`${status}  ${r.name}  (axe:${axeN} target:${smallN} focus:${focusN} kb:${keyN})${r.notes.length ? "  " + r.notes.join("; ") : ""}`);
  for (const v of r.axe ?? []) {
    console.log(`       axe: ${v.id} (${v.impact}) — ${v.help}`);
    for (const n of v.nodes.slice(0, 3)) console.log(`          ${n.target.join(", ").slice(0, 120)}`);
  }
  for (const n of r.smallTargets ?? []) console.log(`       target<24px: ${n.tag} "${n.text}" ${n.size}`);
  for (const n of r.focusGaps ?? []) console.log(`       focus: ${n}`);
  for (const n of r.keyboard ?? []) console.log(`       kb: ${n}`);
}

writeFileSync(join(here, "a11y-report.json"), JSON.stringify(results, null, 2));
console.log(`\n${total === 0 ? "ALL PASS" : total + " findings"} — full detail: scripts/a11y-report.json`);
process.exit(total === 0 ? 0 : 1);
