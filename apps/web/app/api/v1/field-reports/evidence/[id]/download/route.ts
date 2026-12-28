import { NextResponse } from "next/server";
import { readEvidence } from "@core/repos/evidence";
import { visibleFieldReports } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/field-reports/evidence/[id]/download — reviewers only.
 * Evidence is private (docs/06 §6.2): the submitter's own file and the
 * approver/safeguarding class can read it; it is never served publicly and
 * never cached (no-store).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "evidence.view")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Evidence is restricted to report reviewers.", details: [] } },
      { status: 403 },
    );
  }

  const { id } = await params;
  const found = readEvidence(id);
  if (!found) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "No such evidence file.", details: [] } },
      { status: 404 },
    );
  }

  // approver-class sees every in-scope report's evidence (R5: coordinators only
  // their geography); submitters see their own. Scope-aware visibility list is
  // the single gate — it never diverges from the report routes.
  const reports = visibleFieldReports(user);
  const parentVisible = reports.some((r) => r.id === found.meta.fieldReportId);
  const owns = reports.some((r) => r.id === found.meta.fieldReportId && r.submitterId === user.id);
  const sgClass = user.roles.includes("safeguarding_officer"); // child-safety review override
  if (!owns && !parentVisible && !sgClass) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Evidence is restricted to reviewers of this report.", details: [] } },
      { status: 403 },
    );
  }

  const disposition = `attachment; filename="${found.meta.filename.replace(/[^\w.\- ]/g, "_")}"`;
  return new NextResponse(new Uint8Array(found.bytes), {
    status: 200,
    headers: {
      "Content-Type": found.meta.mime,
      "Content-Disposition": disposition,
      "Content-Length": String(found.meta.size),
      "Cache-Control": "private, no-store", // evidence never cached (privacy)
    },
  });
}
