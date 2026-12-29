import { describe, it, expect, beforeEach } from "vitest";
import { st } from "@db/client";
import {
  createProgram, updateProgram, transitionProgram,
  createCampaign, transitionCampaign,
  createBeneficiary, listBeneficiaries, updateBeneficiary,
} from "./programs";
import type { ProgramRecord, CampaignRecord, BeneficiaryRecord } from "./programs";
import { can } from "../auth/permissions";
import type { AuthUser } from "../auth/permissions";

/* ── Workspace module tests: program & campaign lifecycle via the state
   machine (permissions enforced), beneficiary registry with geography
   scope enforcement, audit trail written for every mutation. ── */

const pm: AuthUser = { id: "u-pm", roles: ["programme_manager"], scopes: [{ type: "global" }] };
const admin: AuthUser = { id: "u-admin", roles: ["admin"], scopes: [{ type: "global" }] };
const jaipur: AuthUser = {
  id: "u-jaipur-coord",
  roles: ["district_coordinator"],
  scopes: [{ type: "district", ref: "raj-jaipur" }],
};
const fieldWorker: AuthUser = { id: "u-meena", roles: ["field_worker"], scopes: [{ type: "district", ref: "raj-jaipur" }] };

const PROGRAM_INPUT = {
  title: "Test Program " + Math.random().toString(36).slice(2, 6),
  titleHi: "",
  missionArea: "climate" as const,
  stateName: "Rajasthan",
  districtName: "Jaipur",
  summary: "A test program exercising the full lifecycle.",
  startedOn: "2026-06-01",
};

describe("program lifecycle (state machine + publish capability)", () => {
  it("creates in draft, follows the legal path to published, then archives", () => {
    const created = createProgram(pm, PROGRAM_INPUT);
    expect("error" in created).toBe(false);
    if ("error" in created) return;
    expect(created.status).toBe("draft");

    for (const to of ["in_review", "approved", "published", "active", "completed", "archived"]) {
      const row = transitionProgram(pm, created.id, to) as ProgramRecord | { error: string };
      expect("error" in row).toBe(false);
      if ("error" in row || row === null) return;
      expect(row.status).toBe(to);
    }
  });

  it("rejects illegal jumps (draft → published)", () => {
    const created = createProgram(pm, PROGRAM_INPUT);
    if ("error" in created) throw new Error("create failed");
    const row = transitionProgram(pm, created.id, "published") as ProgramRecord | { error: string };
    expect("error" in row).toBe(true);
  });

  it("admin cannot publish (docs/05 §13: programme_manager/super_admin only)", () => {
    const created = createProgram(admin, PROGRAM_INPUT);
    if ("error" in created) throw new Error("create failed");
    let row: unknown = created;
    for (const to of ["in_review", "approved"]) row = transitionProgram(admin, created.id, to) as ProgramRecord | { error: string };
    expect((row as { status: string }).status).toBe("approved");
    const published = transitionProgram(admin, created.id, "published") as ProgramRecord | { error: string };
    expect(published !== null && "error" in published).toBe(true); // capability gate, not just state machine
  });

  it("update persists edits and writes an audit row", () => {
    const created = createProgram(pm, PROGRAM_INPUT);
    if ("error" in created) throw new Error("create failed");
    const before = auditCount();
    const row = updateProgram(pm, created.id, { summary: "Updated summary for audit test." }) as ProgramRecord | { error: string };
    expect("error" in row).toBe(false);
    expect((row as { summary: string }).summary).toBe("Updated summary for audit test.");
    expect(auditCount()).toBeGreaterThan(before);
  });

  it("publish permission maps to programme_manager and super_admin only", () => {
    expect(can(pm, "project.publish")).toBe(true);
    expect(can(admin, "project.publish")).toBe(false);
  });
});

describe("campaign lifecycle", () => {
  it("draft → in_review → approved → active, and rejects shortcuts", () => {
    const created = createCampaign(pm, {
      title: "Test Campaign " + Math.random().toString(36).slice(2, 6),
      titleHi: "",
      missionArea: "climate",
      stateName: "Rajasthan",
      summary: "Campaign exercising the lifecycle end to end.",
      startsOn: "2026-07-01",
      endsOn: "",
      target: 10,
      unit: "drives",
    });
    expect("error" in created).toBe(false);
    if ("error" in created) return;

    const shortcut = transitionCampaign(pm, created.id, "active") as CampaignRecord | { error: string };
    expect("error" in shortcut).toBe(true);

    let row: CampaignRecord | { error: string } = created;
    for (const to of ["in_review", "approved", "active", "completed"]) {
      row = transitionCampaign(pm, created.id, to) as CampaignRecord | { error: string };
      expect("error" in row).toBe(false);
      if ("error" in row) return;
      expect((row as { status: string }).status).toBe(to);
    }
  });
});

describe("beneficiary registry (scope enforcement, minimal PII)", () => {
  const input = {
    name: "Test Beneficiary",
    gender: "undisclosed" as const,
    ageBand: "6-11" as const,
    stateId: "raj",
    districtId: "raj-jaipur",
    locality: "",
    programId: "",
    supportNote: "",
    consentOnFile: true,
  };

  beforeEach(() => {
    st(`DELETE FROM beneficiaries`).run();
  });

  it("stores age band (not birthdates) and consent flags", () => {
    const b = createBeneficiary(pm, input);
    expect("error" in b).toBe(false);
    if ("error" in b) return;
    expect(b.ageBand).toBe("6-11");
    expect(b.consentOnFile).toBe(true);
    const raw = st(`SELECT * FROM beneficiaries WHERE id = ?`).get(b.id) as Record<string, unknown>;
    expect(Object.keys(raw).some((k) => /birth|dob|guardian/.test(k))).toBe(false);
  });

  it("district coordinator sees and edits only in-scope records", () => {
    createBeneficiary(pm, input);
    createBeneficiary(pm, { ...input, stateId: "del", districtId: "del-east", name: "Delhi Child" });

    const scopedList = listBeneficiaries(jaipur);
    expect(scopedList.length).toBe(1);
    expect(scopedList[0]!.districtId).toBe("raj-jaipur");

    const inScope = scopedList[0]!;
    const okRow = updateBeneficiary(jaipur, inScope.id, { status: "active" }) as BeneficiaryRecord | { error: string };
    expect("error" in okRow).toBe(false);

    // the Delhi record is invisible → treated as not found for this actor
    const delhi = listBeneficiaries(pm).find((b) => b.districtId === "del-east")!;
    const denied = updateBeneficiary(jaipur, delhi.id, { status: "closed" }) as BeneficiaryRecord | { error: string };
    expect("error" in denied).toBe(true);
    expect((denied as { error: string }).error).toBe("out_of_scope");
  });

  it("field workers and volunteers never list beneficiaries", () => {
    createBeneficiary(pm, input);
    expect(listBeneficiaries(fieldWorker).length).toBe(0); // scoped filter drops everything
    const volunteer: AuthUser = { id: "u-vol", roles: ["volunteer"], scopes: [{ type: "district", ref: "raj-jaipur" }] };
    expect(listBeneficiaries(volunteer).length).toBe(0);
  });
});

function auditCount(): number {
  return (st(`SELECT COUNT(*) AS n FROM audit_log`).get() as { n: number }).n;
}
