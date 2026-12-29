import { requireStaff } from "@core/auth/session";
import { getFieldReport } from "@core/repos/platform";
import { repos } from "@core/repos/demo";
import { listEvidence, type EvidenceMeta } from "@core/repos/evidence";
import { allowedGeoForScopes, geoLabel, getState, getDistrict } from "@core/domain/geo";
import { FieldReportForm } from "@ui/field-report-form";
import { EvidenceUpload } from "@ui/evidence-upload";
import { ReportActions } from "@ui/report-actions";
import { OutboxStatus } from "@ui/outbox-status";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Field report" };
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

const kb = (n: number) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);

function EvidenceList({ files }: { files: EvidenceMeta[] }) {
  if (files.length === 0) return <p className="text-small text-muted">No evidence attached yet.</p>;
  return (
    <ul className="queue-list text-small">
      {files.map((e) => (
        <li key={e.id}>
          <strong>{e.filename}</strong> · {e.mime} · {kb(e.size)}
          {e.depictsChildren ? (
            <span className="chip chip-child-rights" style={{ marginLeft: "0.4rem" }}>
              child imagery · consent {e.consentRecorded ? "recorded" : "missing"}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** One of my own field reports (docs/06 §6.1): drafts and returned reports
 * stay editable (autosave), evidence can be attached, and the workflow
 * transitions run through the permission-checked API. Approvers review the
 * same reports in the admin console. */
export default async function MyFieldReportDetailPage({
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

  const { id } = await params;
  const report = getFieldReport(id);
  // own reports only — approvers use /app/admin/field-reports
  if (!report || report.submitterId !== user.id) redirect("/app/field-reports");

  const editable = report.status === "draft" || report.status === "returned";
  const evidence = listEvidence(report.id);

  // edit-mode selects: the scope-narrowed lists, with the report's current
  // project/geography always present so the current selection renders
  const published = editable ? await repos().content.listPublishedProjects() : [];
  const projectOptions = editable
    ? (published.some((p) => p.id === report.projectId)
        ? published.map((p) => ({ id: p.id, title: p.title }))
        : [{ id: report.projectId, title: report.projectId }, ...published.map((p) => ({ id: p.id, title: p.title }))])
    : [];
  const { states, districts } = allowedGeoForScopes(user.scopes);
  const stateOptions = states.some((s) => s.id === report.stateId)
    ? states
    : [...states, getState(report.stateId)].filter((s): s is NonNullable<typeof s> => s !== undefined);
  const districtOptions = districts.some((d) => d.id === report.districtId)
    ? districts
    : [...districts, getDistrict(report.districtId)].filter((d): d is NonNullable<typeof d> => d !== undefined);

  return (
    <section className="section">
      <div className="container">
        <p className="text-small">
          <Link href="/app/field-reports" className="text-link">← My field reports</Link>
        </p>
        <h1>
          {ACTIVITY_LABEL[report.activityType] ?? report.activityType} — {report.activityDate}
        </h1>
        <p className="text-small">
          Status: <span className={`status-chip status-${STATUS_CHIP[report.status] ?? "draft"}`}>{report.status}</span>
          {" · "}
          {geoLabel(report.stateId, report.districtId)}
          {report.reviewerNote ? (
            <>
              {" · reviewer note: "}
              <em>“{report.reviewerNote}”</em>
            </>
          ) : null}
        </p>

        <OutboxStatus />

        <div className="grid-2" style={{ marginTop: "1.25rem" }}>
          <div className="card">
            <h2>{editable ? "Edit report (autosaves)" : "Report"}</h2>
            {editable ? (
              <FieldReportForm
                mode="edit"
                reportId={report.id}
                initial={{
                  projectId: report.projectId,
                  activityType: report.activityType,
                  stateId: report.stateId,
                  districtId: report.districtId,
                  activityDate: report.activityDate,
                  attendanceAdults: String(report.attendanceAdults),
                  attendanceChildren: String(report.attendanceChildren),
                  volunteerHours: report.volunteerHours ? String(report.volunteerHours) : "",
                  narrative: report.narrative,
                }}
                projects={projectOptions}
                allowedStates={stateOptions.map((s) => ({ id: s.id, name: s.nameEn }))}
                allowedDistricts={districtOptions.map((d) => ({ id: d.id, name: d.nameEn, stateId: d.stateId }))}
              />
            ) : (
              <>
                <dl className="detail-list">
                  <div><dt>Project</dt><dd><code>{report.projectId}</code></dd></div>
                  <div><dt>Activity date</dt><dd>{report.activityDate}</dd></div>
                  <div><dt>Attendance</dt><dd>{report.attendanceAdults} adults · {report.attendanceChildren} children</dd></div>
                  <div><dt>Volunteer hours</dt><dd>{report.volunteerHours}</dd></div>
                  <div><dt>Submitted</dt><dd>{new Date(report.createdAt).toLocaleString("en-IN")}</dd></div>
                  <div><dt>Updated</dt><dd>{new Date(report.updatedAt).toLocaleString("en-IN")}</dd></div>
                </dl>
                <h3>Narrative</h3>
                <p>{report.narrative}</p>
              </>
            )}
          </div>

          <div className="card">
            <h2>Submit for review</h2>
            <ReportActions
              id={report.id}
              status={report.status}
              canApprove={false}
              isOwnDraft={true}
            />
            {report.status === "approved" ? (
              <p className="text-small" style={{ marginTop: "0.75rem" }}>
                Certificates for approved activities issue automatically and verify publicly at{" "}
                <code>/verify/:certificateId</code> — see{" "}
                <Link href="/app/my-certificates" className="text-link">My certificates</Link>.
              </p>
            ) : null}
          </div>
        </div>

        <div className="card" style={{ marginTop: "1.25rem" }}>
          <h2>Evidence</h2>
          {editable ? (
            <EvidenceUpload reportId={report.id} attached={evidence.length} />
          ) : (
            <p className="text-small text-muted">
              This report is {report.status}; evidence can no longer be attached.
            </p>
          )}
          <div style={{ marginTop: "0.75rem" }}>
            <EvidenceList files={evidence} />
          </div>
          <p className="help-text">
            Evidence files are private to the review workflow (docs/06 §6.2) — reviewers open them
            inline; they are never served publicly. Child imagery requires a media-consent record
            before upload.
          </p>
        </div>
      </div>
    </section>
  );
}
