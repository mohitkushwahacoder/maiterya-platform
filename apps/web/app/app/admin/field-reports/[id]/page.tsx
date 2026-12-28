import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { visibleFieldReports } from "@core/repos/platform";
import { geoLabel } from "@core/domain/geo";
import { listEvidence, type EvidenceMeta } from "@core/repos/evidence";
import { AdminLayout } from "@ui/admin-layout";
import { ReportActions } from "@ui/report-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Review field report" };
export const dynamic = "force-dynamic";

const ACTIVITY_LABEL: Record<string, string> = {
  education_session: "Education session",
  plantation: "Plantation",
  cleanup: "Clean-up",
  survey: "Survey",
  community_meeting: "Community meeting",
  other: "Other",
};

const STATUS_CHIP: Record<string, string> = {
  draft: "draft",
  submitted: "in_review",
  returned: "returned",
  approved: "approved",
  rejected: "archived",
};

const kb = (n: number) => n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;

/** Inline evidence rendering for reviewer-class roles (docs/06 §6.2: private,
 * reviewers only). Images stream from the no-store download endpoint with the
 * session cookie; PDFs link for download. Submitters (no evidence.view) see
 * only a count so they know files are on record. */
function EvidenceGrid({ files }: { files: EvidenceMeta[] }) {
  if (files.length === 0) {
    return <p className="text-small text-muted">No evidence attached.</p>;
  }
  return (
    <div className="evidence-grid" role="list">
      {files.map((e) => (
        <figure key={e.id} className="evidence-card" role="listitem">
          {e.mime.startsWith("image/") ? (
            <img
              src={`/api/v1/field-reports/evidence/${e.id}/download`}
              alt={`${e.filename} — field evidence (private)`}
              loading="lazy"
              width={240}
              height={180}
              referrerPolicy="same-origin"
            />
          ) : (
            <a className="text-link" href={`/api/v1/field-reports/evidence/${e.id}/download`}>Download {e.filename}</a>
          )}
          <figcaption className="text-small">
            <strong>{e.filename}</strong> · {e.mime} · {kb(e.size)}
            <br />
            <span className="text-muted">by {e.uploadedByName} · {new Date(e.uploadedAt).toLocaleString("en-IN")}</span>
            {e.depictsChildren ? (
              <span className="chip chip-child-rights" style={{ marginLeft: "0.4rem" }}>child imagery · consent {e.consentRecorded ? "recorded" : "missing"}</span>
            ) : null}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Review view for one field report: full narrative, inline evidence, and the
 * workflow transitions (docs/06 §6.1). Page-level authorisation mirrors the
 * API (R5): approvers see their scope ∪ own submissions, submitters their own. */
export default async function ReviewFieldReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  const canApprove = can(user, "field_report.approve");
  const canSubmit = can(user, "field_report.submit");
  if (!canApprove && !canSubmit) redirect("/app/admin");

  const { id } = await params;
  const rows = visibleFieldReports(user);
  const report = rows.find((r) => r.id === id);
  if (!report) redirect("/app/admin/field-reports");

  const canViewEvidence = can(user, "evidence.view");
  const evidence = canViewEvidence ? listEvidence(id) : null;

  return (
    <AdminLayout
      user={user}
      current="field-reports"
      title={`${ACTIVITY_LABEL[report.activityType] ?? report.activityType} — ${report.activityDate}`}
      sub={
        <>
          Status: <span className={`status-chip status-${STATUS_CHIP[report.status] ?? "draft"}`}>{report.status}</span>
          {report.reviewerNote ? <> · reviewer note: “{report.reviewerNote}”</> : null}
        </>
      }
    >
      <div className="grid-2">
        <div className="card">
          <h2>Report</h2>
          <dl className="detail-list">
            <div><dt>Project</dt><dd><code>{report.projectId}</code></dd></div>
            <div><dt>Geography</dt><dd>{geoLabel(report.stateId, report.districtId)}</dd></div>
            <div><dt>Activity date</dt><dd>{report.activityDate}</dd></div>
            <div><dt>Attendance</dt><dd>{report.attendanceAdults} adults · {report.attendanceChildren} children</dd></div>
            <div><dt>Volunteer hours</dt><dd>{report.volunteerHours}</dd></div>
            <div><dt>Submitter</dt><dd>{report.submitterName}</dd></div>
            <div><dt>Submitted</dt><dd>{new Date(report.createdAt).toLocaleString("en-IN")}</dd></div>
            <div><dt>Updated</dt><dd>{new Date(report.updatedAt).toLocaleString("en-IN")}</dd></div>
          </dl>
          <h3>Narrative</h3>
          <p>{report.narrative}</p>
        </div>
        <div className="card">
          <h2>Review decision</h2>
          <ReportActions
            id={report.id}
            status={report.status}
            canApprove={canApprove}
            isOwnDraft={report.submitterId === user.id}
          />
          {report.status === "approved" ? (
            <p className="text-small" style={{ marginTop: "0.75rem" }}>
              Certificates for approved activities issue automatically and verify publicly at <code>/verify/:certificateId</code>.
            </p>
          ) : null}
        </div>
      </div>
      <div className="card" style={{ marginTop: "1.25rem" }}>
        <h2>Evidence</h2>
        {canViewEvidence ? (
          <>
            <EvidenceGrid files={evidence ?? []} />
            <p className="help-text">Private (docs/06 §6.2): reviewers only, never public, no-store delivery. Files are EXIF-stripped and malware-scanned at ingest; child imagery requires a media-consent record before any reuse outside this review.</p>
          </>
        ) : (
          <p className="text-small text-muted">
            Evidence on file is visible to report reviewers (evidence.view capability).
          </p>
        )}
      </div>
    </AdminLayout>
  );
}
