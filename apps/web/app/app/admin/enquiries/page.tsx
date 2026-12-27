import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { QueueActions } from "@ui/queue-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Enquiries" };
export const dynamic = "force-dynamic";

export default async function AdminEnquiriesPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");
  if (!can(user, "enquiry.manage")) {
    return (
      <AdminLayout user={user} current="enquiries" title="Enquiries" sub="Your roles do not include enquiry management.">
        <p className="form-error">This module requires the enquiry.manage capability.</p>
      </AdminLayout>
    );
  }

  const rows = await repos().enquiries.listAll();
  const slaDays = 3;

  return (
    <AdminLayout
      user={user}
      current="enquiries"
      title="Enquiries"
      sub={`Queues by type · SLA target ${slaDays} working days · note trail is audit-logged.`}
    >
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No enquiries yet. The public contact form feeds this queue.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>From</th>
                <th>Type</th>
                <th>Message</th>
                <th>Status</th>
                <th>Age</th>
                <th className="actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const ageDays = Math.floor((Date.now() - new Date(r.submittedAt).getTime()) / 86400000);
                const breached = ageDays > slaDays && !["closed", "responded"].includes(r.status);
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.fromName}</strong>
                      {r.organisation ? <><br /><span className="text-small text-muted">{r.organisation}</span></> : null}
                    </td>
                    <td><span className="chip chip-climate">{r.enquiryType}</span></td>
                    <td className="text-small" style={{ maxWidth: "34ch" }}>{r.message.slice(0, 140)}{r.message.length > 140 ? "…" : ""}</td>
                    <td><span className={`status-chip status-${r.status === "new" ? "draft" : r.status === "closed" ? "archived" : "in_review"}`}>{r.status}</span></td>
                    <td className="text-small">
                      {ageDays}d{breached ? <span className="status-chip status-warn" style={{ marginLeft: "0.4rem" }}>SLA</span> : null}
                    </td>
                    <td className="actions">
                      <QueueActions
                        endpoint="/api/v1/admin/enquiries"
                        id={r.id}
                        options={[
                          { value: "in_progress", label: "Start (in progress)" },
                          { value: "responded", label: "Responded" },
                          { value: "closed", label: "Closed" },
                          { value: "new", label: "Re-open" },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="help-text">Contact details stay on the record view; list pages never expose e-mails or phones.</p>
    </AdminLayout>
  );
}
