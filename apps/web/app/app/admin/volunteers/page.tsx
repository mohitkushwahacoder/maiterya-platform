import { requireStaff } from "@core/auth/session";
import { can, inScope, geoScope } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { QueueActions } from "@ui/queue-actions";
import { geoLabel } from "@core/domain/geo";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Volunteer Review Queue" };
export const dynamic = "force-dynamic";

/** Review queue (FR-VOL-002) with R5 scope enforcement: coordinators see
 * applications from their state/district only; global reviewers see all. */
export default async function VolunteerReviewPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");
  if (!can(user, "volunteer_application.review")) {
    return (
      <AdminLayout user={user} current="volunteers" title="Volunteer applications" sub="Your roles do not include volunteer review.">
        <p className="form-error">This module requires the volunteer_application.review capability.</p>
      </AdminLayout>
    );
  }

  const all = await repos().volunteerApplications.listAll();
  const rows = all.filter((a) => inScope(user, { scope: { stateId: a.stateId, districtId: a.districtId } }));
  const g = geoScope(user);
  const scopeNote = g === "all"
    ? "You review applications from every state."
    : `Scope (R5): you review applications from ${g.stateIds.length ? `your state(s): ${g.stateIds.join(", ")}` : ""}${g.districtIds.length ? ` your district(s): ${g.districtIds.join(", ")}` : ""}.`;

  return (
    <AdminLayout
      user={user}
      current="volunteers"
      title="Volunteer applications"
      sub="submitted → under review → approve / decline / info requested. Every decision is audit-logged with actor, time and note."
    >
      <p className="help-text">{scopeNote}</p>
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No applications in your scope right now. The public form feeds this queue.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Where</th>
                <th>Interests</th>
                <th>Availability</th>
                <th>Submitted</th>
                <th>Status</th>
                <th className="actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.name}</strong><br /><span className="text-small text-muted">{r.city ?? ""}</span></td>
                  <td className="text-small">{geoLabel(r.stateId, r.districtId)}</td>
                  <td className="text-small">{r.interests.join(", ")}</td>
                  <td className="text-small">{r.availability} · {r.preferredMode}</td>
                  <td className="text-small">{r.submittedAt.slice(0, 10)}</td>
                  <td><span className={`status-chip status-${r.status === "approved" ? "published" : r.status === "declined" ? "archived" : r.status === "submitted" ? "draft" : "in_review"}`}>{r.status}</span></td>
                  <td className="actions">
                    {r.status === "approved" || r.status === "declined" ? (
                      <span className="text-small text-muted">decided</span>
                    ) : (
                      <QueueActions
                        endpoint="/api/v1/admin/volunteer-applications"
                        id={r.id}
                        bodyKey="action"
                        placeholder="Note for the review trail…"
                        options={[
                          { value: "approve", label: "Approve" },
                          { value: "decline", label: "Decline" },
                          { value: "request_info", label: "Request info" },
                        ]}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="help-text">
        Child-facing assignment is a separate, later gate: induction training record + safeguarding
        authorisation flag — enforced server-side before any assignment (FR-VOL-005). Contact details stay internal to the review.
      </p>
    </AdminLayout>
  );
}
