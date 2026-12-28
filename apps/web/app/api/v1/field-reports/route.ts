import { NextResponse } from "next/server";
import { fieldReportSchema } from "@core/validation/schemas";
import {
  createFieldReport, updateFieldReport, transitionFieldReport,
  getFieldReport, visibleFieldReports, audit, actorLabel,
} from "@core/repos/platform";
import { issueForFieldReport, type Certificate } from "@core/repos/certificates";
import { can, canOnRecord, inScope } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError, notFound, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

function forbidden(message = "Not authorised.") {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message, details: [] } },
    { status: 403 },
  );
}

/** GET /api/v1/field-reports — own reports for workers; approvers see their
 * scope ∪ own submissions (R5: global scope sees all; state/district
 * coordinators see their geography) (docs/12 §2.6). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) return forbidden();

  const rows = await Promise.resolve(visibleFieldReports(user));
  return ok({ reports: rows });
}

/** POST /api/v1/field-reports — create a draft (field_report.submit capability).
 * Scoped submitters (state/district coordinators) may only file within their
 * geography (R5 scope enforcement). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "field_report.submit")) return forbidden();

  const parsed = await parseBody(req, fieldReportSchema);
  if ("response" in parsed) return parsed.response;

  if (!inScope(user, { scope: { stateId: parsed.data.stateId, districtId: parsed.data.districtId } })) {
    return forbidden("Your scope does not cover this state/district.");
  }

  try {
    const report = createFieldReport(
      {
        projectId: parsed.data.projectId,
        activityType: parsed.data.activityType,
        stateId: parsed.data.stateId,
        districtId: parsed.data.districtId,
        activityDate: parsed.data.activityDate,
        attendanceAdults: parsed.data.attendanceAdults,
        attendanceChildren: parsed.data.attendanceChildren,
        volunteerHours: parsed.data.volunteerHours ?? 0,
        narrative: parsed.data.narrative,
      },
      user,
    );
    audit(user, "field_report.create", "field_report", report.id, `draft ${report.activityType} on ${report.activityDate}`);
    return ok({ report }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

/** PATCH /api/v1/field-reports?id= — autosave edits to a draft (own drafts only). */
export async function PATCH(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "field_report.submit")) return forbidden();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return notFound("Report id required.");

  // autosave is the author's own draft (R5: no cross-author edits)
  const existing = getFieldReport(id);
  if (existing && existing.submitterId !== user.id) return forbidden("Only the author can autosave this draft.");

  const parsed = await parseBody(req, fieldReportSchema.partial());
  if ("response" in parsed) return parsed.response;

  const next = await Promise.resolve(updateFieldReport(id, parsed.data as Partial<Parameters<typeof updateFieldReport>[1]>));
  if (!next) return notFound("Report not found or not editable (only drafts autosave).");
  return ok({ report: next }, parsed.requestId);
}

/** PUT /api/v1/field-reports?id=&action=submit|approve|return|reject — workflow
 * transition. Approver decisions (approve/return/reject) require the record's
 * geography to be inside the actor's scope (R5 coordinator enforcement). */
export async function PUT(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) return forbidden();

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const action = url.searchParams.get("action") as "submit" | "approve" | "return" | "reject" | null;
  if (!id || !action) return badRequest("Report id and action are required.");

  const needed =
    action === "submit" ? "field_report.submit"
    : action === "approve" ? "field_report.approve"
    : "field_report.approve"; // return/reject are approver-class decisions
  if (!can(user, needed)) {
    return forbidden(`Your roles cannot ${action} field reports.`);
  }

  // scope check (R5): approve/return/reject need the record in scope; submit is
  // the author's own act (or a scoped in-geography filing)
  const report = getFieldReport(id);
  if (report) {
    const recordScope = { scope: { stateId: report.stateId, districtId: report.districtId } };
    if (action === "submit") {
      if (report.submitterId !== user.id && !inScope(user, recordScope)) {
        return forbidden("Your scope does not cover this state/district.");
      }
    } else if (!canOnRecord(user, "field_report.approve", recordScope)) {
      return forbidden("Your scope does not cover this state/district.");
    }
  }

  let note = "";
  try {
    const raw = await req.json().catch(() => ({}));
    note = typeof (raw as { note?: unknown }).note === "string" ? (raw as { note: string }).note.slice(0, 2000) : "";
  } catch {
    note = "";
  }

  const result = await Promise.resolve(transitionFieldReport(id, action, note || undefined));
  if (!result.ok) {
    return result.reason === "not_found"
      ? notFound("Report not found.")
      : badRequest(`Cannot ${action} a report in its current state.`);
  }
  audit(user, `field_report.${action}`, "field_report", id, `${actorLabel(user)} ${action}ed field report ${id}`);

  // R3 exit criterion (docs/17): approval issues the participation
  // certificate automatically — numbered, publicly verifiable (docs/06 §5.5).
  let certificates: Certificate[] = [];
  if (result.report.status === "approved") {
    const outcome = issueForFieldReport(id, user);
    certificates = outcome.issued;
  }
  return ok({ report: result.report, certificates });
}
