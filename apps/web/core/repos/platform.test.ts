import { describe, it, expect, beforeEach } from "vitest";
import {
  registerUser, changeRole, usersDb,
  createFieldReport, transitionFieldReport, listFieldReports, updateFieldReport,
  createIndicator, newIndicatorVersion, listIndicators,
  createObservation, verifyObservation, listObservations, publicImpactSummary,
  audit, listAudit, notify, listNotifications,
} from "./platform";
import type { AuthUser } from "../auth/permissions";

const staff: AuthUser = { id: "u-1", roles: ["programme_manager"], scopes: [{ type: "global" }] };
const verifier: AuthUser = { id: "u-2", roles: ["programme_manager"], scopes: [{ type: "global" }] };

describe("platform: users registry (docs/06 §1, docs/16 §3.1)", () => {
  it("registers volunteer-class accounts, rejects duplicates and weak passwords", () => {
    const a = registerUser("newuser@example.org", "GoodPassword!123", "New User", "en");
    expect("error" in a && a.error).toBeFalsy();
    if (!("error" in a)) expect(a.roles).toEqual(["volunteer"]);
    expect(registerUser("newuser@example.org", "GoodPassword!123", "New User", "en")).toEqual({ error: "exists" });
    expect(registerUser("weak@example.org", "short", "Weak", "en")).toEqual({ error: "weak_password" });
  });

  it("enforces sensitive-role disjointness on grant", () => {
    const u = registerUser("sens@example.org", "GoodPassword!123", "Sens", "en");
    if ("error" in u) throw new Error("seed failed");
    // volunteer has no sensitive role yet → grant finance ok
    const g = changeRole(u.id, "finance_manager", "grant");
    expect("error" in g).toBe(false);
    // finance + safeguarding must now conflict
    const conflict = changeRole(u.id, "safeguarding_officer", "grant");
    expect("error" in conflict && conflict.error).toBe("sensitive_conflict");
    // revoke → grant other class works
    changeRole(u.id, "finance_manager", "revoke");
    const g2 = changeRole(u.id, "safeguarding_officer", "grant");
    expect("error" in g2).toBe(false);
  });
});

describe("platform: field reports (docs/06 §6.1)", () => {
  const input = {
    projectId: "p1", activityType: "plantation" as const,
    stateId: "s-del", districtId: "d-ggn",
    activityDate: "2026-12-20",
    attendanceAdults: 12, attendanceChildren: 0, volunteerHours: 8,
    narrative: "Plantation drive with the resident welfare association.",
  };

  it("walks draft → submitted → approved", () => {
    const r = createFieldReport(input, staff);
    expect(r.status).toBe("draft");
    const ok = transitionFieldReport(r.id, "submit");
    expect(ok.ok && ok.report.status).toBe("submitted");
    const done = transitionFieldReport(r.id, "approve", "checked");
    expect(done.ok && done.report.status).toBe("approved");
    // approved cannot be submitted again
    const again = transitionFieldReport(r.id, "submit");
    expect(again.ok).toBe(false);
  });

  it("returns for rework and counts aggregate attendance only", () => {
    const r = createFieldReport(input, staff);
    transitionFieldReport(r.id, "submit");
    const back = transitionFieldReport(r.id, "return", "add photos");
    expect(back.ok && back.report.status).toBe("returned");
    // returned drafts autosave again
    const saved = updateFieldReport(r.id, { narrative: "Updated narrative with more detail here." });
    expect(saved?.narrative).toContain("Updated");
    expect(saved?.attendanceChildren).toBe(0);
    expect(listFieldReports({ submitterId: "u-1" })).toHaveLength(2);
  });
});

describe("platform: impact module (docs/06 §8)", () => {
  beforeEach(() => {
    // fresh observation rows per test via distinct periods
  });

  it("versions indicator definitions without rewriting history", () => {
    const ind = createIndicator({
      key: "test_indicator", nameEn: "Test", nameHi: "टेस्ट",
      unit: "n", indicatorType: "output", definition: "Counts test things per event.",
    });
    const v2 = newIndicatorVersion(ind.id, "Counts test things per event, deduplicated.");
    expect(v2?.version).toBe(2);
    expect(listIndicators().find((i) => i.id === ind.id)?.definition).toContain("deduplicated");
  });

  it("publishes only verified observations to public aggregates", () => {
    const ind = listIndicators().find((i) => i.key === "saplings_planted")!;
    const o1 = createObservation(ind.id, "TEST-P1", 100, "fr-1", staff);
    if ("error" in o1) throw new Error("obs failed");
    // unverified → not in public summary
    expect(publicImpactSummary().some((a) => a.period === "TEST-P1")).toBe(false);
    const v = verifyObservation(o1.id, "verify", verifier);
    expect(v?.status).toBe("verified");
    expect(publicImpactSummary().some((a) => a.period === "TEST-P1" && a.value === 100)).toBe(true);
    // rejected observations never publish
    const o2 = createObservation(ind.id, "TEST-P2", 200, "fr-2", staff);
    if ("error" in o2) throw new Error("obs failed");
    verifyObservation(o2.id, "reject", verifier);
    expect(publicImpactSummary().some((a) => a.period === "TEST-P2")).toBe(false);
    expect(listObservations("rejected")).toHaveLength(1);
  });
});

describe("platform: audit + notifications", () => {
  it("logs events newest-first with actor labels", () => {
    audit(staff, "test.action", "thing", "t1", "a test event");
    const rows = listAudit(10);
    expect(rows[0]!.summary).toBe("a test event");
    expect(rows[0]!.actorName).toBe("Programme Manager");
  });

  it("scopes notifications to the recipient", () => {
    notify("u-9", "test", "Title", "Body");
    expect(listNotifications("u-9")).toHaveLength(1);
    expect(listNotifications("u-8")).toHaveLength(0);
  });
});
