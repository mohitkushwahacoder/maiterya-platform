/* Visual smoke: fetch rendered pages, verify non-trivial HTML structure + key markers present. */
const pages = [
  { path: "/", mustContain: ["site-header", "hero", "brand-mark", "impact-tile", "footer-grid", "progress-bar"] },
  { path: "/campaigns", mustContain: ["progress", "CAMP-2026", "Green India"] },
  { path: "/campaigns/green-india-10000-trees", mustContain: ["Green India", "progress-meta", "18%"] },
  { path: "/programmes", mustContain: ["Green Schools Programme", "Know Your Rights Programme"] },
  { path: "/child-rights/get-help", mustContain: ["contact-number", "112", "1098", "not an emergency service"] },
  { path: "/knowledge?q=plastic", mustContain: ["plastic-and-your-locality", "1 result"] },
  { path: "/login", mustContain: ["form", "email"] },
];

const base = "http://localhost:3114";
let failures = 0;
for (const { path, mustContain } of pages) {
  const html = await (await fetch(base + path)).text();
  const missing = mustContain.filter((m) => !html.includes(m));
  const size = html.length;
  const ok = missing.length === 0 && size > 2000;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${path}  (${(size / 1024).toFixed(1)} KB)` + (missing.length ? `  missing: ${missing.join(", ")}` : ""));
}

// CSS check: stylesheet must define the component classes the pages reference
const css = (await (await fetch(base + "/")).text());
const cssLinks = css.match(/href="([^"]+\.css[^"]*)"/g) ?? [];
let cssOk = false;
if (cssLinks.length) {
  const sheetUrl = base + cssLinks[0].replace(/href="|"/g, "");
  const sheet = await (await fetch(sheetUrl)).text();
  const classes = [".hero", ".card", ".btn-primary", ".site-header", ".impact-tile", ".progress-bar", ".field", ".footer-grid", ".contact-number", ".event-date"];
  const missingCss = classes.filter((c) => !sheet.includes(c));
  cssOk = missingCss.length === 0;
  console.log(`${cssOk ? "PASS" : "FAIL"}  stylesheet defines all ${classes.length} component classes` + (missingCss.length ? ` — missing: ${missingCss.join(", ")}` : ""));
}

process.exit(failures === 0 && cssOk ? 0 : 1);
