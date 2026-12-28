import { describe, it, expect } from "vitest";
import {
  setUserScopes, usersDb, registerUser, listAudit,
  createFieldReport, transitionFieldReport, visibleFieldReports, getFieldReport,
} from "./platform";
import { canOnRecord, inScope } from "../auth/permissions";
import { login, resolveSession } from "../auth/session";
import type { AuthUser } from "../auth/permissions";

/* ── R5 coordinator scope enforcement (docs/05 §4 rule 2): scope assignment
   validation, scope-filtered queues, record-level authorisation on the review
   workflows, and session freshness after a scope change. Negative cases are
   the point — they are the platform's trust boundary. ── */

const admin: AuthUser = { id: "u-admin", roles: ["admin"], scopes: [{ type: "global" }] };
const rajCoord: AuthUser = { id: "u-raj-coord", roles: ["state_coordinator"], scopes: [{ type: "state", ref: "raj" }] };
const jaipurCoord: AuthUser = { id: "u-jaipur-coord", roles: ["district_coordinator"], scopes: [{ type: "district", ref: "raj-jaipur" }] };

const newTarget = () => {
  const u = registerUser(`scope${Math.random().toString(36).slice(2, 8)}@example.org`, "GoodPassword!123", "Scope Target", "en");
  if ("error" in u) throw new Error("seed failed");
  return u;
};

describe("scope assignment service (R5)", () => {
  it("validates geography refs against the geo module", () => {
    const t = newTarget();
    // bad state ref
    expect(setUserScopes(t.id, [{ type: "state", ref: "atlantis" }], admin, "test")).toEqual({ error: "invalid_scope" });
    // bad district ref
    expect(setUserScopes(t.id, [{ type: "district", ref: "raj-nowhere" }], admin, "test")).toEqual({ error: "invalid_scope" });
    // unknown project ref
    expect(setUserScopes(t.id, [{ type: "project", ref: "p-none" }], admin, "test")).toEqual({ error: "invalid_scope" });
    // missing ref on a scoped entry
    expect(setUserScopes(t.id, [{ type: "state" }], admin, "test")).toEqual({ error: "invalid_scope" });
    // global must not carry a ref
    expect(setUserScopes(t.id, [{ type: "global", ref: "raj" }], admin, "test")).toEqual({ error: "invalid_scope" });
    // empty list
    expect(setUserScopes(t.id, [], admin, "test")).toEqual({ error: "empty_scope" });
    // unknown user
    expect(setUserScopes("u-nope", [{ type: "state", ref: "raj" }], admin, "test")).toEqual({ error: "not_found" });
  });

  it("stores valid scopes, dedupes repeats and audit-logs before/after", () => {
    const t = newTarget();
    const res = setUserScopes(
      t.id,
      [
        { type: "state", ref: "raj" },
        { type: "district", ref: "raj-jaipur" },
        { type: "district", ref: "raj-jaipur" }, // duplicate collapses
        { type: "project", ref: "p1" },
      ],
      admin,
      "regional expansion",
    );
    expect("error" in res).toBe(false);
    if ("error" in res) return;
    expect(res.scopes).toEqual([
      { type: "state", ref: "raj" },
      { type: "district", ref: "raj-jaipur" },
      { type: "project", ref: "p1" },
    ]);
    // persisted
    expect(usersDb().get(t.id)?.scopes).toHaveLength(3);
    // audit trail carries the change with before/after
    const ev = listAudit(10).find((e) => e.action === "user.scope.set" && e.targetId === t.id);
    expect(ev).toBeDefined();
    expect(ev?.summary).toContain("state:raj");
    expect(ev?.after).toContain('"raj-jaipur"');
  });
});

describe("scope-filtered field-report queue (R5)", () => {
  it("a state coordinator sees only their state's reports", () => {
    const rows = visibleFieldReports(rajCoord);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.stateId === "raj")).toBe(true);
    expect(rows.some((r) => r.id === "fr-demo-1")).toBe(true);   // raj-jaipur
    expect(rows.some((r) => r.id === "fr-demo-3")).toBe(true);   // raj-ajmer
    expect(rows.some((r) => r.id === "fr-demo-2")).toBe(false);  // del
  });

  it("a district coordinator sees only their district (+ own submissions)", () => {
    const rows = visibleFieldReports(jaipurCoord);
    expect(rows.some((r) => r.id === "fr-demo-1")).toBe(true);   // raj-jaipur
    expect(rows.some((r) => r.id === "fr-demo-3")).toBe(false);  // raj-ajmer
    expect(rows.some((r) => r.id === "fr-demo-2")).toBe(false);  // del
  });

  it("global approvers still see everything; submitters only their own", () => {
    const pm: AuthUser = { id: "u-rev", roles: ["programme_manager"], scopes: [{ type: "global" }] };
    expect(visibleFieldReports(pm).some((r) => r.id === "fr-demo-2")).toBe(true);
    const worker: AuthUser = { id: "u-nobody", roles: ["field_worker"], scopes: [{ type: "global" }] };
    expect(visibleFieldReports(worker)).toHaveLength(0);
  });
});

describe("record-level authorisation on review workflows (R5)", () => {
  const scopeOf = (r: { stateId: string; districtId: string }) => ({ scope: { stateId: r.stateId, districtId: r.districtId } });

  it("NEGATIVE: an out-of-scope coordinator cannot approve another state's report", () => {
    const delReport = getFieldReport("fr-demo-2")!; // del-east
    expect(delReport.stateId).toBe("del");
    expect(canOnRecord(jaipurCoord, "field_report.approve", scopeOf(delReport))).toBe(false);
    expect(canOnRecord(rajCoord, "field_report.approve", scopeOf(delReport))).toBe(false);
    // the route composition denies: role check passes, scope check fails
    const allowed = canOnRecord(jaipurCoord, "field_report.approve", scopeOf(delReport));
    expect(allowed).toBe(false);
  });

  it("POSITIVE: an in-scope coordinator can approve their geography's report end-to-end", () => {
    const own = createFieldReport(
      {
        projectId: "p1", activityType: "plantation", stateId: "raj", districtId: "raj-jaipur",
        activityDate: "2026-12-22", attendanceAdults: 10, attendanceChildren: 0,
        volunteerHours: 8, narrative: "In-scope plantation drive the coordinator can approve.",
      },
      jaipurCoord,
    );
    transitionFieldReport(own.id, "submit");
    // district coordinator: record in scope + role capable
    expect(canOnRecord(jaipurCoord, "field_report.approve", scopeOf(own))).toBe(true);
    const done = transitionFieldReport(own.id, "approve", "verified in scope");
    expect(done.ok && done.report.status).toBe("approved");
  });

  it("NEGATIVE: cross-district within the same state is still out of scope", () => {
    const ajmer = getFieldReport("fr-demo-3")!; // raj-ajmer
    expect(ajmer.districtId).toBe("raj-ajmer");
    expect(canOnRecord(jaipurCoord, "field_report.approve", scopeOf(ajmer))).toBe(false);
    // but the state coordinator covers the whole state
    expect(canOnRecord(rajCoord, "field_report.approve", scopeOf(ajmer))).toBe(true);
  });

  it("NEGATIVE: a scoped coordinator cannot review another state's volunteer application or concern", () => {
    // seeded demo rows: va-demo-2 (del) / ec-demo-2 (del) — invisible to raj/ jaipur scope
    const delApp = { stateId: "del", districtId: "del-new" };
    const delConcern = { stateId: "del", districtId: "del-east" };
    expect(canOnRecord(rajCoord, "volunteer_application.review", { scope: delApp })).toBe(false);
    expect(canOnRecord(jaipurCoord, "concern.review", { scope: delConcern })).toBe(false);
    // in-scope rows pass the same composition
    const rajApp = { stateId: "raj", districtId: "raj-jaipur" };
    expect(canOnRecord(jaipurCoord, "volunteer_application.review", { scope: rajApp })).toBe(true);
    expect(canOnRecord(rajCoord, "concern.review", { scope: rajApp })).toBe(true);
    // list filtering composition the routes use (inScope over listAll)
    const seeded = [
      { id: "va-demo-1", stateId: "raj", districtId: "raj-jaipur" },
      { id: "va-demo-2", stateId: "del", districtId: "del-new" },
      { id: "va-demo-3", stateId: "kar", districtId: "kar-bengaluru" },
    ];
    const visibleToRaj = seeded.filter((a) => inScope(rajCoord, { scope: { stateId: a.stateId, districtId: a.districtId } }));
    expect(visibleToRaj.map((a) => a.id)).toEqual(["va-demo-1"]);
    const visibleToJaipur = seeded.filter((a) => inScope(jaipurCoord, { scope: { stateId: a.stateId, districtId: a.districtId } }));
    expect(visibleToJaipur.map((a) => a.id)).toEqual(["va-demo-1"]);
  });
});

describe("session freshness after scope changes (R5)", () => {
  it("a live session picks up a scope change on the next request", async () => {
    const loginResult = await login("raj.coordinator@maiterya.example", "ChangeMe!Coord123");
    if ("error" in loginResult) throw new Error("coordinator login failed");
    const before = await resolveSession(loginResult.token);
    expect(before?.scopes).toEqual([{ type: "state", ref: "raj" }]);

    // admin narrows the coordinator to a district scope
    const changed = setUserScopes("u-raj-coord", [{ type: "district", ref: "raj-kota" }], admin, "realignment");
    expect("error" in changed).toBe(false);

    const after = await resolveSession(loginResult.token);
    expect(after?.scopes).toEqual([{ type: "district", ref: "raj-kota" }]);
    // the narrowed scope now gates records accordingly
    expect(inScope(after, { scope: { stateId: "raj", districtId: "raj-kota" } })).toBe(true);
    expect(inScope(after, { scope: { stateId: "raj", districtId: "raj-jaipur" } })).toBe(false);

    // restore for other suites
    setUserScopes("u-raj-coord", [{ type: "state", ref: "raj" }], admin, "restore");
  });
});
