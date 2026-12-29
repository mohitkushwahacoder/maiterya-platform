import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { listFieldReports } from "@core/repos/platform";
import { listEvidence } from "@core/repos/evidence";
import { geoLabel } from "@core/domain/geo";
import { OutboxStatus } from "@ui/outbox-status";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My field reports" };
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

/** Submitter-side field reports (docs/06 §6.1): the field officer's own
 * drafts and submissions — the capture surface that feeds the admin review
 * queue. Works offline through the device outbox (R5 PWA evaluation). */
export default async function MyFieldReportsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!can(user, "field_report.submit")) redirect("/app");

  const rows = listFieldReports({ submitterId: user.id });

  return (
    <section className="section">
      <div className="container">
        <h1>My field reports</h1>
        <p className="text-small">
          Capture field activity, queue it when offline, submit for review when ready. Draft →
          submitted → approved / returned / rejected. Approval issues participation certificates
          automatically.
        </p>

        <OutboxStatus />

        <p style={{ margin: "1.25rem 0" }}>
          <Link href="/app/field-reports/new" className="btn btn-primary btn-sm">
            File a new field report
          </Link>{" "}
          <Link href="/app" className="text-link">
            ← Workspace
          </Link>
        </p>

        {rows.length === 0 ? (
          <div className="empty-state">
            <p>No field reports yet. File your first one — it works even without a network connection.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Date</th>
                  <th>Geography</th>
                  <th>Attendance</th>
                  <th>Hours</th>
                  <th>Evidence</th>
                  <th>Status</th>
                  <th className="actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const evidence = listEvidence(r.id);
                  return (
                    <tr key={r.id}>
                      <td>{ACTIVITY_LABEL[r.activityType] ?? r.activityType}</td>
                      <td className="text-small">{r.activityDate}</td>
                      <td className="text-small">{geoLabel(r.stateId, r.districtId)}</td>
                      <td className="text-small">
                        {r.attendanceAdults} adults · {r.attendanceChildren} children
                      </td>
                      <td className="text-small">{r.volunteerHours}</td>
                      <td className="text-small">
                        {evidence.length === 0 ? (
                          <span className="text-muted">none</span>
                        ) : (
                          `${evidence.length} file${evidence.length > 1 ? "s" : ""}`
                        )}
                      </td>
                      <td>
                        <span className={`status-chip status-${STATUS_CHIP[r.status] ?? "draft"}`}>
                          {r.status}
                        </span>
                        {r.status === "returned" ? <span className="text-small"> · rework</span> : null}
                      </td>
                      <td className="actions">
                        <Link className="text-link" href={`/app/field-reports/${r.id}`}>
                          {r.status === "draft" || r.status === "returned" ? "Edit / submit" : "View"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="help-text">
          Beneficiary data rule (docs/06 §6.4): aggregate counts only — no names, no household
          identifiers. Evidence is private to the review workflow and never served publicly.
        </p>
      </div>
    </section>
  );
}
