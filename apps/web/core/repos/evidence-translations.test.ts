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

  it("strips EXIF metadata at ingest — stored bytes carry no APP1/EXIF segment (docs/06 §3.5)", () => {
    const r = createFieldReport(input, worker);
    // minimal structural JPEG: SOI + APP1(EXIF) + DQT + SOS header + entropy + EOI
    // (JPEG length values count the 2 length bytes: 18-byte payload → length 20, 8 → 10)
    const exifPayload = Buffer.concat([
      Buffer.from([0xff, 0xd8]),                          // SOI
      Buffer.from([0xff, 0xe1, 0x00, 0x14]),              // APP1, length 20
      Buffer.from("Exif\0\0", "latin1"),
      Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0x90, 0x01, 0x07, 0x00]),
      Buffer.from([0xff, 0xdb, 0x00, 0x45]),              // DQT
      Buffer.alloc(67, 0x11),
      Buffer.from([0xff, 0xda, 0x00, 0x0a, 0x01, 0x01, 0x00, 0x02, 0x00, 0x00, 0x3f, 0x00]), // SOS
      Buffer.from([0x12, 0x34, 0x56]),
      Buffer.from([0xff, 0xd9]),                          // EOI
    ]);
    const meta = attachEvidence(
      r.id,
      { filename: "geo-tagged.jpg", mime: "image/jpeg", size: exifPayload.length, bytes: exifPayload },
      { depictsChildren: false, consentRecorded: false },
      worker,
    );
    const found = readEvidence(meta.id)!;
    const text = found.bytes.toString("latin1");
    expect(text).not.toContain("Exif");
    // SOI / DQT / SOS / EOI survive; the stored size reflects the stripped bytes
    expect(found.bytes[0]).toBe(0xff);
    expect(found.bytes[1]).toBe(0xd8);
    expect(found.bytes.subarray(-2).equals(Buffer.from([0xff, 0xd9]))).toBe(true);
    expect(found.bytes.length).toBeLessThan(exifPayload.length);
    expect(meta.size).toBe(found.bytes.length);
    expect(listEvidence(r.id)[0]!.size).toBe(found.bytes.length);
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
