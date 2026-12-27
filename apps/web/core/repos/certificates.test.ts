import { describe, it, expect } from "vitest";
import {
  createFieldReport, transitionFieldReport,
  createIndicator, createObservation, verifyObservation,
} from "./platform";
import {
  issueForFieldReport, listForUser, verifyCertificate, revokeCertificate,
} from "./certificates";
import type { AuthUser } from "../auth/permissions";

const staff: AuthUser = { id: "u-1", roles: ["programme_manager"], scopes: [{ type: "global" }] };
const approver: AuthUser = { id: "u-2", roles: ["programme_manager"], scopes: [{ type: "global" }] };

const input = {
  projectId: "p1", activityType: "plantation" as const,
  stateId: "s-del", districtId: "d-ggn",
  activityDate: "2026-12-20",
  attendanceAdults: 10, attendanceChildren: 0, volunteerHours: 6,
  narrative: "Plantation drive with the resident welfare association.",
};

describe("certificates: issue on approved field report (docs/06 §5.5, R3 exit)", () => {
  it("issues nothing for unapproved reports; issues on approval; idempotent re-approve", () => {
    const r = createFieldReport(input, staff);
    // draft → no certificate yet
    const early = issueForFieldReport(r.id, approver);
    expect(early.issued).toHaveLength(0);

    // submit then approve: certificate issues
    transitionFieldReport(r.id, "submit");
    transitionFieldReport(r.id, "approve", "checked");
    const outcome = issueForFieldReport(r.id, approver);
    expect(outcome.issued).toHaveLength(1);

    const cert = outcome.issued[0]!;
    expect(cert.id).toMatch(/^MAI-\d{4}-\d{6}$/);
    expect(cert.seq).toBeGreaterThanOrEqual(1);
    expect(cert.userId).toBe(staff.id);
    expect(cert.hours).toBe(6);
    expect(cert.fieldReportId).toBe(r.id);

    // re-running the approval path issues nothing new (idempotent)
    const again = issueForFieldReport(r.id, approver);
    expect(again.issued).toHaveLength(0);
    expect(again.skipped).toBe(1);
  });

  it("numbers sequentially across reports", () => {
    const a = createFieldReport(input, staff);
    transitionFieldReport(a.id, "submit");
    transitionFieldReport(a.id, "approve", "ok");
    const b = createFieldReport({ ...input, activityDate: "2026-12-21" }, staff);
    transitionFieldReport(b.id, "submit");
    transitionFieldReport(b.id, "approve", "ok");
    const first = issueForFieldReport(a.id, approver).issued[0]!;
    const second = issueForFieldReport(b.id, approver).issued[0]!;
    expect(second.seq).toBe(first.seq + 1);
    expect(second.id).not.toBe(first.id);
  });
});

describe("certificates: public verification + revocation", () => {
  it("verifies by public id, finds nothing for unknown ids", () => {
    const r = createFieldReport(input, staff);
    transitionFieldReport(r.id, "submit");
    transitionFieldReport(r.id, "approve", "ok");
    const cert = issueForFieldReport(r.id, approver).issued[0]!;

    const found = verifyCertificate(cert.id);
    expect(found?.id).toBe(cert.id);
    expect(found?.userName).toBeTruthy();
    expect(verifyCertificate("MAI-1900-000001")).toBeNull();
    expect(verifyCertificate("not-a-cert")).toBeNull();
  });

  it("lists per user and revokes with reason, visible publicly", () => {
    const r = createFieldReport(input, staff);
    transitionFieldReport(r.id, "submit");
    transitionFieldReport(r.id, "approve", "ok");
    const cert = issueForFieldReport(r.id, approver).issued[0]!;

    expect(listForUser(staff.id).some((c) => c.id === cert.id)).toBe(true);
    expect(listForUser("u-nobody")).toHaveLength(0);

    const revoked = revokeCertificate(cert.id, approver, "report found fraudulent");
    expect(revoked?.revokedAt).toBeTruthy();
    expect(revoked?.revokedReason).toBe("report found fraudulent");
    // still verifiable publicly, but shows the revoked state
    const still = verifyCertificate(cert.id);
    expect(still?.revokedAt).toBeTruthy();
    expect(revokeCertificate("MAI-1900-000001", approver, "x")).toBeNull();
  });
});
