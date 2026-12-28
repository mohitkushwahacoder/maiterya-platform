import { NextResponse } from "next/server";
import { attachEvidence, listEvidence, uploadValidation } from "@core/repos/evidence";
import { visibleFieldReports, audit, actorLabel } from "@core/repos/platform";
import { scanForMalware } from "@core/media/scan";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const MAX_BODY = 11 * 1024 * 1024; // hard body cap above the per-type limits

/**
 * GET /api/v1/field-reports/evidence?id=<reportId> — metadata list for a
 * report. Callers need report visibility (own report or approver class).
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("Report id is required.");

  // R5: approver visibility is scope-aware (global sees all; coordinators see
  // their geography ∪ own submissions) — evidence never leaks cross-scope.
  const reports = visibleFieldReports(user);
  if (!reports.some((r) => r.id === id)) return notFound("Report not found or not visible to you.");
  return ok({ evidence: listEvidence(id) });
}

/**
 * POST /api/v1/field-reports/evidence?id=<reportId> — multipart attach.
 * Uploaders can only attach to their own reports (or be approver-class);
 * depicts-children consent flag is mandatory and audit-logged (docs/06 §6.2).
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "evidence.upload")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Your roles cannot attach evidence.", details: [] } },
      { status: 403 },
    );
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("Report id is required.");

  // R5: attach rights follow scope-aware visibility (own report or in-scope
  // approver); a coordinator cannot attach evidence to another state's report.
  const reports = visibleFieldReports(user);
  const report = reports.find((r) => r.id === id);
  if (!report) return notFound("Report not found or not yours to attach evidence to.");
  if (report.status === "approved") {
    return badRequest("Approved reports are locked; evidence can no longer be attached.");
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return badRequest("A file field named 'file' is required.");
  if (file.size === 0) return badRequest("Empty file rejected.");
  if (file.size > MAX_BODY) return badRequest("File too large for any accepted type (images ≤ 8MB, PDF ≤ 10MB).");

  const check = uploadValidation(file.type || "", file.size);
  if (!check.ok) return badRequest(check.reason);

  // consent-tag rule: child imagery requires the uploader to confirm a
  // media-consent record exists before the file can leave the review workflow.
  const depicts = String(form?.get("depictsChildren") ?? "false") === "true";
  const consent = String(form?.get("consentRecorded") ?? "false") === "true";
  if (depicts && !consent) {
    return badRequest(
      "This file is tagged as depicting identifiable children; a media-consent record must be confirmed before it can be attached (docs/06 §3.5).",
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  // malware-scan hook (docs/06 §3.5): runs before the repo is touched. An
  // unclean verdict is refused with a 422 and audited — never stored.
  const scan = scanForMalware(bytes, file.name || "unnamed");
  if (!scan.clean) {
    audit(user, "evidence.scan_rejected", "field_report", id,
      `${actorLabel(user)} upload rejected by malware scan: ${scan.signature ?? "infected"}`,
      { after: { filename: file.name, engine: scan.engine, signature: scan.signature ?? "infected" } });
    return NextResponse.json(
      { error: {
        code: "MALWARE_DETECTED",
        message: `Upload rejected by malware scanning (${scan.engine}).`,
        details: [{ from: "scan", text: scan.signature ?? "infected" }],
      } },
      { status: 422 },
    );
  }

  const meta = attachEvidence(
    id,
    { filename: file.name || "unnamed", mime: file.type || "application/octet-stream", size: file.size, bytes },
    { depictsChildren: depicts, consentRecorded: consent },
    user,
  );
  return ok({ evidence: meta, scan: { engine: scan.engine, clean: true } });
}
