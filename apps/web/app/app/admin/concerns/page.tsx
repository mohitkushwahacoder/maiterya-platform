import { requireStaff } from "@core/auth/session";
import { can, inScope, geoScope } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { geoLabel } from "@core/domain/geo";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { QueueActions } from "@ui/queue-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Concerns" };
export const dynamic = "force-dynamic";

/** Environmental concern review queue (docs/06 §6.3 workflow). */
export default async function AdminConcernsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");
  if (!can(user, "concern.review")) {
    return (
      <AdminLayout user={user} current="concerns" title="Concerns" sub="Your roles do not include concern review.">
        <p className="form-error">This module requires the concern.review capability.</p>
      </AdminLayout>
    );
  }

  const all = await repos().concerns.listAll();
  const rows = all.filter((c) => inScope(user, { scope: { stateId: c.stateId, districtId: c.districtId } }));
  const g = geoScope(user);
  const scopeNote = g === "all"
    ? "You review concerns from every state."
    : `Scope (R5): you review concerns from ${g.stateIds.length ? `your state(s): ${g.stateIds.join(", ")}` : ""}${g.districtIds.length ? ` your district(s): ${g.districtIds.join(", ")}` : ""}.`;

  return (
    <AdminLayout
      user={user}
      current="concerns"
      title="Concern reports"
      sub="submitted → under review → needs info / assigned → action recorded → closed. Submitters track progress by ticket number."
    >
      <p className="help-text">{scopeNote}</p>
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No concern reports yet. The public form feeds this queue.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Category</th>
                <th>Description</th>
                <th>Where</th>
                <th>Status</th>
                <th className="actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><code>{r.ticketNo}</code></td>
                  <td><span className="chip chip-child-rights">{r.category}</span></td>
                  <td className="text-small" style={{ maxWidth: "36ch" }}>{r.description.slice(0, 120)}{r.description.length > 120 ? "…" : ""}</td>
                  <td className="text-small">
                    {geoLabel(r.stateId, r.districtId)}
                    {r.locality ? <><br />{r.locality}</> : null}
                    <br /><span className="text-muted">seen {r.observedOn}</span>
                  </td>
                  <td><span className={`status-chip status-${r.status === "submitted" ? "draft" : r.status === "closed" ? "archived" : "in_review"}`}>{r.status}</span></td>
                  <td className="actions">
                    <QueueActions
                      endpoint="/api/v1/admin/concerns"
                      id={r.id}
                      options={[
                        { value: "under_review", label: "Under review" },
                        { value: "needs_info", label: "Needs info" },
                        { value: "assigned", label: "Assigned" },
                        { value: "action_recorded", label: "Action recorded" },
                        { value: "closed", label: "Closed" },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="help-text">Contact e-mail never appears in this view; the resolution narrative may be published (anonymised) as a knowledge-centre story.</p>
    </AdminLayout>
  );
}
