import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { listAudit } from "@core/repos/platform";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Audit trail" };
export const dynamic = "force-dynamic";

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; target?: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");
  if (!can(user, "audit.view")) {
    return (
      <AdminLayout user={user} current="audit" title="Audit trail" sub="Requires the audit.view capability.">
        <p className="form-error">Only safeguarding, finance and admin classes can view the audit trail.</p>
      </AdminLayout>
    );
  }

  const { action, target } = await searchParams;
  let rows = listAudit(300);
  if (action) rows = rows.filter((r) => r.action.includes(action));
  if (target) rows = rows.filter((r) => r.targetType === target);

  return (
    <AdminLayout
      user={user}
      current="audit"
      title="Audit trail"
      sub="Every privileged action is logged with actor, target and reason. Before/after payloads are masked in this list view."
    >
      <div className="admin-toolbar">
        {[
          { label: "All", action: "", target: "" },
          { label: "Content", action: "", target: "article" },
          { label: "Users & roles", action: "user", target: "" },
          { label: "Field reports", action: "field_report", target: "" },
          { label: "Impact", action: "observation", target: "" },
          { label: "Enquiries", action: "enquiry", target: "" },
          { label: "Concerns", action: "concern", target: "" },
        ].map((f) => (
          <Link
            key={f.label}
            href={`/app/admin/audit?action=${f.action}&target=${f.target}`}
            className="filter-chip"
            aria-pressed={action === f.action && target === f.target}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="empty-state"><p>No events match this filter yet.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>When</th><th>Actor</th><th>Action</th><th>Summary</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="text-small">{new Date(r.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td>{r.actorName}</td>
                  <td><code>{r.action}</code></td>
                  <td className="text-small">{r.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
