#!/usr/bin/env node
/* load-test.mjs — R4 close-out load test (docs/17 R4: "load test at 10x
 * expected launch traffic"; docs/04 NFR-PER-004 p95 <= 500ms API reads).
 *
 * Traffic model (documented assumption): a district-level NGO launch peaks
 * around ~10 requests/s sustained (content pages + verification lookups);
 * 10x expected = >= 100 requests/s offered.
 *
 * Two phases:
 *   A. 10x launch traffic — TARGET_RPS offered, users paced (not saturating),
 *      each simulated user arriving from its own IP (X-Forwarded-For, as a
 *      real multi-visitor audience). Acceptance: served >= 100 rps,
 *      error rate < 1%, p95 API reads <= 500ms (NFR-PER-004).
 *   B. saturation probe — CONCURRENCY users issuing back-to-back requests
 *      for PROBE seconds to find the throughput ceiling. 429s here are the
 *      platform's per-IP read protection doing its job (60/min/IP) and are
 *      reported separately, not as server failures.
 *
 * Usage: node scripts/load-test.mjs [BASE]   (production build server)
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] ?? process.env.BASE ?? "http://localhost:3100";
const TARGET_RPS = Number(process.env.TARGET_RPS ?? 130);
const PHASE_A_S = Number(process.env.PHASE_A_S ?? 45);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 100);
const PROBE_S = Number(process.env.PROBE_S ?? 20);

/* weighted public traffic mix (pages + public APIs) */
const MIX = [
  { weight: 30, path: "/", kind: "page" },
  { weight: 10, path: "/programmes", kind: "page" },
  { weight: 10, path: "/impact", kind: "page" },
  { weight: 10, path: "/donate", kind: "page" },
  { weight: 5, path: "/knowledge?q=plastic", kind: "page" },
  { weight: 20, path: "/api/v1/verify/MAI-2026-000001", kind: "api" },
  { weight: 10, path: "/api/v1/donations/config", kind: "api" },
  { weight: 5, path: "/api/v1/help/contacts", kind: "api" },
];
const TOTAL_W = MIX.reduce((a, m) => a + m.weight, 0);
function pick() {
  let r = Math.random() * TOTAL_W;
  for (const m of MIX) {
    if ((r -= m.weight) < 0) return m;
  }
  return MIX[0];
}

async function timedGet(path, ip) {
  const t0 = performance.now();
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { "accept": "text/html,application/json", "x-forwarded-for": ip },
    });
    await res.arrayBuffer(); // drain so latency includes full response
    return { status: res.status, ms: performance.now() - t0 };
  } catch (e) {
    return { status: 0, ms: performance.now() - t0, err: String(e).slice(0, 80) };
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ipOf = (i) => `10.${20 + (i % 40)}.${Math.floor(i / 250) % 250}.${(i % 250) + 1}`;

function summarize(samples) {
  const n = samples.length;
  const pct = (arr, p) => {
    if (!arr.length) return NaN;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
  };
  const ok = samples.filter((s) => s.status >= 200 && s.status < 300);
  const limited = samples.filter((s) => s.status === 429);
  const errors = samples.filter((s) => s.status !== 0 && !(s.status >= 200 && s.status < 300) && s.status !== 429);
  const transport = samples.filter((s) => s.status === 0);
  const byKind = (kind) => samples.filter((s) => s.kind === kind).map((s) => s.ms);
  const stat = (arr) => ({
    n: arr.length,
    p50: Math.round(pct(arr, 50)),
    p95: Math.round(pct(arr, 95)),
    p99: Math.round(pct(arr, 99)),
    max: Math.round(Math.max(...arr, 0)),
  });
  return {
    n,
    served: ok.length,
    rateLimited: limited.length,
    httpErrors: errors.length,
    transport: transport.length,
    errorRate: Number((((errors.length + transport.length) / n) * 100).toFixed(3)),
    pages: stat(byKind("page")),
    api: stat(byKind("api")),
  };
}

console.log(`target: ${BASE}  phase A: ${TARGET_RPS} rps offered for ${PHASE_A_S}s  phase B: ${CONCURRENCY} users x ${PROBE_S}s`);

/* warmup: prime render caches + JIT */
for (let i = 0; i < 50; i++) await timedGet(MIX[i % MIX.length].path, `10.30.0.${i + 1}`);

/* ── phase A: paced 10x launch traffic ────────────────────────────── */
{
  const users = 60;
  const perUserRps = TARGET_RPS / users;
  const t0 = performance.now();
  const deadline = t0 + PHASE_A_S * 1000;
  const samples = [];
  async function user(i) {
    const ip = ipOf(i);
    while (performance.now() < deadline) {
      const m = pick();
      const r = await timedGet(m.path, ip);
      samples.push({ ...r, kind: m.kind });
      await sleep(1000 / perUserRps);
    }
  }
  await Promise.all(Array.from({ length: users }, (_, i) => user(i)));
  const elapsedS = (performance.now() - t0) / 1000;
  const s = summarize(samples);
  const rps = s.n / elapsedS;
  console.log(`\n== phase A: 10x launch traffic (${users} paced users, ${elapsedS.toFixed(1)}s) ==`);
  console.log(`requests: ${s.n}  served: ${s.served}  rate-limited: ${s.rateLimited}  errors: ${s.httpErrors + s.transport}`);
  console.log(`achieved: ${rps.toFixed(1)} rps   pages ${JSON.stringify(s.pages)}   api ${JSON.stringify(s.api)}`);
  const checks = [
    { name: "served throughput >= 100 rps (10x expected launch traffic)", pass: (s.served / elapsedS) >= 100, value: `${(s.served / elapsedS).toFixed(1)} rps` },
    { name: "error rate < 1%", pass: s.errorRate < 1, value: `${s.errorRate}%` },
    { name: "p95 API reads <= 500ms (NFR-PER-004)", pass: s.api.p95 <= 500, value: `${s.api.p95}ms` },
    { name: "p95 pages <= 800ms", pass: s.pages.p95 <= 800, value: `${s.pages.p95}ms` },
  ];
  for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name}  [${c.value}]`);
  globalThis.__phaseA = { rps: Number(rps.toFixed(1)), ...s, checks };
}

/* ── phase B: saturation probe ─────────────────────────────────────── */
{
  const deadline = performance.now() + PROBE_S * 1000;
  const samples = [];
  async function worker(i) {
    const ip = `192.168.${Math.floor(i / 250) % 250}.${(i % 250) + 1}`;
    while (performance.now() < deadline) {
      const m = pick();
      const r = await timedGet(m.path, ip);
      samples.push({ ...r, kind: m.kind });
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => worker(i)));
  const s = summarize(samples);
  console.log(`\n== phase B: saturation probe (${CONCURRENCY} users, closed model) ==`);
  console.log(`requests: ${s.n}  achieved: ${(s.n / PROBE_S).toFixed(1)} rps  429 (per-IP read protection): ${s.rateLimited}  server errors: ${s.httpErrors + s.transport}`);
  console.log(`pages ${JSON.stringify(s.pages)}   api ${JSON.stringify(s.api)}`);
  globalThis.__phaseB = { rps: Number((s.n / PROBE_S).toFixed(1)), ...s };
}

const report = {
  base: BASE,
  date: new Date().toISOString(),
  model: {
    assumption: "district-level NGO launch peaks ~10 rps sustained; 10x = >= 100 rps offered",
    phaseA: { users: 60, targetRps: TARGET_RPS, seconds: PHASE_A_S, mix: MIX },
    phaseB: { concurrency: CONCURRENCY, seconds: PROBE_S },
  },
  phaseA: globalThis.__phaseA,
  phaseB: globalThis.__phaseB,
};
writeFileSync(join(here, "load-report.json"), JSON.stringify(report, null, 2));
console.log(`\nreport: scripts/load-report.json`);
const failed = (globalThis.__phaseA.checks ?? []).filter((c) => !c.pass).length;
process.exit(failed === 0 ? 0 : 1);
