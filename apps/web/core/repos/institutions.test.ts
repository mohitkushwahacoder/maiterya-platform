import { describe, it, expect } from "vitest";
import { st } from "@db/client";
import {
  createInstitution,
  getInstitution,
  listInstitutions,
  updateInstitution,
  addInstitutionNote,
  linkProject,
  unlinkProject,
  institutionLinks,
  institutionNotes,
  csrUtilisationReport,
} from "./institutions";
import { csrReportPdf } from "./csr-report-pdf";
import { listAudit } from "./platform";
import { can } from "../auth/permissions";
import { randomUUID } from "node:crypto";
import type { AuthUser } from "../auth/permissions";

/* ── Institution records + CSR utilisation reporting (R5 second increment,
   docs/06 §9 P1, docs/15 §7): status machine, geography validation, links and
   engagement notes, and the one-source-of-truth utilisation report. Negative
   authorisation cases are the point — institution.manage belongs to the
   partnership class alone, and donor identities never reach partner-facing
   surfaces (docs/15 §9 rule 3). ── */

const partner: AuthUser = { id: "u-partner", roles: ["partnership_manager"], scopes: [{ type: "global" }] };
const admin: AuthUser = { id: "u-admin", roles: ["admin"], scopes: [{ type: "global" }] };
const rajCoord: AuthUser = { id: "u-raj-coord", roles: ["state_coordinator"], scopes: [{ type: "state", ref: "raj" }] };

describe("institution records (docs/06 §9 P1)", () => {
  it("seeds demo institutions with links and notes on first boot", () => {
    const rows = listInstitutions();
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.some((r) => r.name === "GreenEarth CSR Foundation" && r.institutionType === "corporate")).toBe(true);
    expect(rows.some((r) => r.institutionType === "school" && r.stateId === "raj")).toBe(true);
    expect(rows.some((r) => r.institutionType === "government")).toBe(true);
    const school = rows.find((r) => r.institutionType === "school")!;
    expect(institutionLinks(school.id).length).toBeGreaterThan(0);
    expect(institutionNotes(school.id).length).toBeGreaterThan(0);
  });

  it("creates a record with validated geography and audit-logs the creation", () => {
    const res = createInstitution(
      {
        name: "Sunrise Public School",
        institutionType: "school",
        stateId: "up",
        districtId: "up-lucknow",
        contactName: "Anil Yadav",
        contactEmail: "anil@sunrise.example",
        contactPhone: "+91 522 234 5678",
        note: "Approached via the school enquiry form; head of school wants an eco-club.",
      },
      partner,
    );
    expect("error" in res).toBe(false);
    if ("error" in res) return;
    expect(res.status).toBe("active");
    expect(getInstitution(res.id)?.name).toBe("Sunrise Public School");
    expect(institutionNotes(res.id)).toHaveLength(1); // first engagement note
    const ev = listAudit(20).find((e) => e.action === "institution.create" && e.targetId === res.id);
    expect(ev).toBeDefined();
    expect(ev?.summary).toContain("Sunrise Public School");
  });

  it("rejects unknown state/district refs", () => {
    expect(createInstitution(
      { name: "X", institutionType: "ngo", stateId: "atlantis", districtId: "", contactName: "P Q", contactEmail: "x@y.example" },
      admin,
    )).toEqual({ error: "invalid_geo" });
    expect(createInstitution(
      { name: "X", institutionType: "ngo", stateId: "raj", districtId: "raj-nowhere", contactName: "P Q", contactEmail: "x@y.example" },
      admin,
    )).toEqual({ error: "invalid_geo" });
  });

  it("enforces the status machine: archived is terminal", () => {
    const inst = createInstitution(
      { name: "Pause Test College", institutionType: "college", stateId: "del", districtId: "del-new", contactName: "A B", contactEmail: "a@b.example" },
      admin,
    );
    if ("error" in inst) throw new Error("seed failed");
    // active → inactive ok
    expect(updateInstitution(inst.id, { status: "inactive" }, partner, "engagement paused")).toMatchObject({ status: "inactive" });
    // inactive → active ok
    expect(updateInstitution(inst.id, { status: "active" }, partner, "resumed")).toMatchObject({ status: "active" });
    // active → archived ok
    expect(updateInstitution(inst.id, { status: "archived" }, partner, "partnership ended")).toMatchObject({ status: "archived" });
    // archived → anything is a bad state
    expect(updateInstitution(inst.id, { status: "active" }, partner, "try revive")).toEqual({ error: "bad_state" });
    expect(updateInstitution("inst-none", { status: "inactive" }, partner, "test")).toEqual({ error: "not_found" });
    const ev = listAudit(20).find((e) => e.action === "institution.status" && e.targetId === inst.id);
    expect(ev).toBeDefined();
    expect(ev?.after).toContain("archived");
  });

  it("links projects with validation: unknown project and duplicates rejected", () => {
    const inst = createInstitution(
      { name: "Link Test NGO", institutionType: "ngo", stateId: "kar", districtId: "kar-mysuru", contactName: "C D", contactEmail: "c@d.example" },
      partner,
    );
    if ("error" in inst) throw new Error("seed failed");
    const bad = linkProject(inst.id, "p-none", "nope", partner);
    expect("error" in bad && bad.error).toBe("bad_project");
    const first = linkProject(inst.id, "p1", "eco-club host", partner);
    expect("error" in first).toBe(false);
    const dup = linkProject(inst.id, "p1", "again", partner);
    expect("error" in dup && dup.error).toBe("duplicate");
    expect(institutionLinks(inst.id)).toHaveLength(1);
    // unlink with reason, audit-logged
    expect(unlinkProject(inst.id, "p1", partner, " programme concluded")).toEqual({ ok: true });
    expect(institutionLinks(inst.id)).toHaveLength(0);
    const ev = listAudit(20).find((e) => e.action === "institution.unlink" && e.targetId === inst.id);
    expect(ev).toBeDefined();
    expect(ev?.summary).toContain("reason");
  });

  it("logs engagement notes with author trail", () => {
    const inst = createInstitution(
      { name: "Note Test Govt", institutionType: "government", stateId: "mah", districtId: "mah-pune", contactName: "E F", contactEmail: "e@f.example" },
      admin,
    );
    if ("error" in inst) throw new Error("seed failed");
    const n = addInstitutionNote(inst.id, "District officer confirmed venue for the January workshop.", partner);
    expect("error" in n).toBe(false);
    expect(institutionNotes(inst.id).some((x) => x.note.includes("January workshop"))).toBe(true);
    expect(addInstitutionNote("inst-none", "x", partner)).toEqual({ error: "not_found" });
  });
});

describe("CSR utilisation report (docs/15 §7 — one source of truth)", () => {
  it("computes per-project figures from the finance aggregates", () => {
    // donor + expense fixtures straight into the finance tables the
    // projectUtilisation() aggregate reads — the report must reflect them
    const donationId = randomUUID();
    st(`INSERT INTO donations (id, payment_order_id, donor_user_id, donor_name, donor_email, amount_paise,
        currency, purpose, project_id, is_foreign_source, is_80g_eligible, received_at, status)
       VALUES (?, ?, NULL, 'Testdonor Namevalue', 'donor@example.org', 5000000, 'INR', 'project', 'p2', 0, 0, '2026-11-01T05:00:00.000Z', 'active')`)
      .run(donationId, randomUUID());
    st(`INSERT INTO expenses (id, project_id, category, amount_paise, voucher_ref, incurred_on, note,
        recorded_by, recorded_by_name, recorded_at)
       VALUES (?, 'p2', 'programme', 2000000, 'V-9001', '2026-11-15', NULL, 'u-finance', 'Finance Manager', '2026-11-15T05:00:00.000Z')`)
      .run(randomUUID());

    // inst-2 is linked to p2 in the seed
    const report = csrUtilisationReport("inst-2");
    expect("error" in report).toBe(false);
    if ("error" in report) return;
    const line = report.projects.find((p) => p.projectId === "p2");
    expect(line).toBeDefined();
    expect(line?.receivedPaise).toBe(5000000);   // ₹50,000
    expect(line?.spentPaise).toBe(2000000);      // ₹20,000
    expect(line?.balancePaise).toBe(3000000);   // ₹30,000
    expect(report.totals.receivedPaise).toBe(5000000);
    // period derives from the earliest linkage
    expect(report.period.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("never carries donor identities — PDF bytes contain amounts, not donor PII", () => {
    const report = csrUtilisationReport("inst-2");
    expect("error" in report).toBe(false);
    if ("error" in report) return;
    // structured report: figures only
    const flat = JSON.stringify(report);
    expect(flat).not.toContain("Testdonor");
    expect(flat).not.toContain("donor@example.org");
    // rendered PDF: same guarantee (docs/15 §9 rule 3)
    const bytes = csrReportPdf(report).toString("latin1");
    expect(bytes).toContain("GreenEarth CSR Foundation");
    expect(bytes).not.toContain("Testdonor Namevalue");
    expect(bytes).not.toContain("donor@example.org");
    expect(bytes.startsWith("%PDF-1.4")).toBe(true);
    expect(bytes.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("unknown institution reports not_found", () => {
    expect(csrUtilisationReport("inst-none")).toEqual({ error: "not_found" });
  });
});

describe("authorisation for institution management (negative cases)", () => {
  it("institution.manage belongs to the partnership class alone", () => {
    expect(can(partner, "institution.manage")).toBe(true);
    expect(can(admin, "institution.manage")).toBe(true);
    // coordinators run geography-scoped queues — not the partner registry
    expect(can(rajCoord, "institution.manage")).toBe(false);
    // programme/content/finance classes are out too
    expect(can({ id: "u-rev", roles: ["programme_manager"], scopes: [{ type: "global" }] }, "institution.manage")).toBe(false);
    expect(can({ id: "u-finance", roles: ["finance_manager"], scopes: [{ type: "global" }] }, "institution.manage")).toBe(false);
    expect(can(null, "institution.manage")).toBe(false);
  });
});
