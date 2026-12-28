import { describe, it, expect } from "vitest";
import {
  createFieldReport, transitionFieldReport,
} from "./platform";
import {
  uploadValidation, attachEvidence, listEvidence, readEvidence,
} from "./evidence";
import {
  requestTranslation, listTranslationRequests, advanceTranslation,
} from "./translations";
import { certificatePdf } from "./certificate-pdf";
import { issueForFieldReport } from "./certificates";
import type { AuthUser } from "../auth/permissions";

const worker: AuthUser = { id: "u-w", roles: ["field_worker"], scopes: [{ type: "global" }] };
const approver: AuthUser = { id: "u-a", roles: ["programme_manager"], scopes: [{ type: "global" }] };
const editor: AuthUser = { id: "u-e", roles: ["content_editor"], scopes: [{ type: "global" }] };

const input = {
  projectId: "p1", activityType: "cleanup" as const,
  stateId: "s-del", districtId: "d-ggn", activityDate: "2026-12-23",
  attendanceAdults: 12, attendanceChildren: 0, volunteerHours: 4,
  narrative: "Lake-front clean-up with the residents' association.",
};

describe("evidence (docs/06 §6.2)", () => {
  it("accepts images ≤ 8MB and PDFs ≤ 10MB, rejects others", () => {
    expect(uploadValidation("image/jpeg", 5 * 1024 * 1024)).toEqual({ ok: true });
    expect(uploadValidation("application/pdf", 9 * 1024 * 1024)).toEqual({ ok: true });
    expect(uploadValidation("image/jpeg", 9 * 1024 * 1024).ok).toBe(false);
    expect(uploadValidation("application/pdf", 11 * 1024 * 1024).ok).toBe(false);
    expect(uploadValidation("video/mp4", 1024).ok).toBe(false);
    expect(uploadValidation("application/zip", 1024).ok).toBe(false);
  });

  it("attaches privately, lists, and reads back bytes", () => {
    const r = createFieldReport(input, worker);
    const meta = attachEvidence(
      r.id,
      { filename: "site-photo.jpg", mime: "image/jpeg", size: 3, bytes: Buffer.from([1, 2, 3]) },
      { depictsChildren: false, consentRecorded: false },
      worker,
    );
    expect(meta.depictsChildren).toBe(false);
    expect(listEvidence(r.id)).toHaveLength(1);

    const found = readEvidence(meta.id);
    expect(found).not.toBeNull();
    expect(found!.bytes.length).toBe(3);
    expect(readEvidence("no-such-id")).toBeNull();
  });
});

describe("translation workflow (docs/06 §3.4)", () => {
  it("runs request → start → markTranslated → review → publish with audit stamps", () => {
    const req = requestTranslation("art-1", editor);
    expect(req.status).toBe("requested");

    const started = advanceTranslation(req.id, "start", editor);
    expect(started.ok && started.request.status).toBe("in_progress");

    const translated = advanceTranslation(req.id, "markTranslated", editor, { machineAssisted: true });
    expect(translated.ok && translated.request.machineAssisted).toBe(true);

    const reviewed = advanceTranslation(req.id, "review", editor);
    expect(reviewed.ok && reviewed.request.status).toBe("reviewed");
    expect(reviewed.ok && reviewed.request.reviewerId).toBe(editor.id);

    const published = advanceTranslation(req.id, "publish", editor);
    expect(published.ok && published.request.status).toBe("published");

    // bad states refuse: re-publishing a published request
    const again = advanceTranslation(req.id, "publish", editor);
    expect(again.ok).toBe(false);
  });

  it("lists by status and finds unknown ids", () => {
    expect(listTranslationRequests("requested").every((r) => r.status === "requested")).toBe(true);
    expect(advanceTranslation("nope", "start", editor).ok).toBe(false);
  });
});

describe("certificate PDF (docs/06 §5.5)", () => {
  it("renders a valid PDF with the certificate ID inside", () => {
    const r = createFieldReport(input, worker);
    transitionFieldReport(r.id, "submit");
    transitionFieldReport(r.id, "approve", "ok");
    const cert = issueForFieldReport(r.id, approver).issued[0]!;

    const pdf = certificatePdf(cert);
    const head = pdf.subarray(0, 8).toString("latin1");
    expect(head.startsWith("%PDF-1.")).toBe(true);
    const text = pdf.toString("latin1");
    expect(text).toContain("Certificate of Participation");
    expect(text).toContain(cert.id);
    expect(text).toContain(cert.userName);
    expect(text).toContain("%%EOF");
  });

  it("marks revoked certificates in the PDF", () => {
    const r = createFieldReport(input, worker);
    transitionFieldReport(r.id, "submit");
    transitionFieldReport(r.id, "approve", "ok");
    const cert = issueForFieldReport(r.id, approver).issued[0]!;
    cert.revokedAt = "2026-12-24T00:00:00.000Z";
    cert.revokedReason = "fraudulent report";
    const text = certificatePdf(cert).toString("latin1");
    expect(text).toContain("REVOKED");
    expect(text).toContain("fraudulent report");
  });
});
