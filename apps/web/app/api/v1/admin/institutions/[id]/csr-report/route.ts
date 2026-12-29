import { NextResponse } from "next/server";
import { csrUtilisationReport } from "@core/repos/institutions";
import { csrReportPdf } from "@core/repos/csr-report-pdf";
import { audit, actorLabel } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/institutions/:id/csr-report — the CSR-facing utilisation
 * report (docs/15 §7: generated as PDF from the same aggregates — one source
 * of truth; no separate spreadsheet path). Figures only: donor identities
 * never appear on this surface (docs/15 §9 rule 3). Every generation is
 * audit-logged `institution.csr_report` (exports are audit-logged, docs/16 §3.9).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }

  const { id } = await params;
  const report = csrUtilisationReport(id);
  if ("error" in report) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Institution not found.", details: [] } },
      { status: 404 },
    );
  }

  audit(
    actor,
    "institution.csr_report",
    "institution",
    id,
    `${actorLabel(actor)} generated a CSR utilisation report for ${report.institution.name}: ${report.projects.length} linked project(s), received INR ${(report.totals.receivedPaise / 100).toLocaleString("en-IN")}, utilised INR ${(report.totals.spentPaise / 100).toLocaleString("en-IN")}`,
    { after: { projects: report.projects.length, totalsPaise: report.totals } },
  );

  const bytes = csrReportPdf(report);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="csr-utilisation-${id}.pdf"`,
      "Content-Length": String(bytes.length),
    },
  });
}
