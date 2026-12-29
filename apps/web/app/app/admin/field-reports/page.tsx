import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { visibleFieldReports } from "@core/repos/platform";
import { listEvidence } from "@core/repos/evidence";
import { geoLabel } from "@core/domain/geo";
import { AdminLayout } from "@ui/admin-layout";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Field reports" };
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

/** Field-report queue + review (docs/06 §6.1). Approvers see their scope ∪
 * own submissions (R5); field officers see their own drafts/submissions. Rows
 * link to the review view where evidence renders inline for reviewer-class
 * roles. */
export default async function AdminFieldReportsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  const canApprove = can(user, "field_report.approve");
  const canSubmit = can(user, "field_report.submit");
  if (!canApprove && !canSubmit) redirect("/app/admin");

  const rows = visibleFieldReports(user);

  return (
    <AdminLayout
      user={user}
      current="field-reports"
      title="Field reports"
      sub="draft → submitted → approved / returned / rejected. Approval issues numbered participation certificates automatically; evidence renders in the review view."
    >
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No field reports yet. Field officers file reports from My field reports (works offline) and they land in this queue.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Activity</th>
                <th>Date</th>
                <th>Project</th>
                <th>Attendance</th>
                <th>Hours</th>
                <th>Submitter</th>
                <th>Evidence</th>
                <th>Status</th>
                <th className="actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const evidence = can(user, "evidence.view") ? listEvidence(r.id) : null;
                return (
                  <tr key={r.id}>
                    <td>{ACTIVITY_LABEL[r.activityType] ?? r.activityType}</td>
                    <td className="text-small">{r.activityDate}</td>
                    <td className="text-small"><code>{r.projectId}</code><br /><span className="text-muted">{geoLabel(r.stateId, r.districtId)}</span></td>
                    <td className="text-small">{r.attendanceAdults} adults · {r.attendanceChildren} children</td>
                    <td className="text-small">{r.volunteerHours}</td>
                    <td className="text-small">{r.submitterName}</td>
                    <td className="text-small">
                      {evidence === null ? "—" : evidence.length === 0
                        ? <span className="text-muted">none</span>
                        : <span aria-label={`${evidence.length} evidence files`}>{evidence.length} file{evidence.length > 1 ? "s" : ""}{evidence.some((e) => e.depictsChildren) ? " · child imagery" : ""}</span>}
                    </td>
                    <td><span className={`status-chip status-${STATUS_CHIP[r.status] ?? "draft"}`}>{r.status}</span></td>
                    <td className="actions">
                      <Link className="text-link" href={`/app/admin/field-reports/${r.id}`}>Review</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="help-text">Beneficiary data rule (docs/06 §6.4): reports carry aggregate counts only — no names, no household identifiers. Evidence is private and never served publicly.</p>
    </AdminLayout>
  );
}
