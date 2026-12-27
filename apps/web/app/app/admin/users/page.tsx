import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { usersDb } from "@core/repos/platform";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { RoleActions } from "@ui/role-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Users & roles" };
export const dynamic = "force-dynamic";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");
  if (!can(user, "users.manage")) {
    return (
      <AdminLayout user={user} current="users" title="Users & roles" sub="Requires the users.manage capability.">
        <p className="form-error">Only admins manage users and roles.</p>
      </AdminLayout>
    );
  }

  const { role } = await searchParams;
  let rows = [...usersDb().values()];
  if (role) rows = rows.filter((r) => r.roles.includes(role));
  rows.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  const isSuper = user.roles.includes("super_admin");

  return (
    <AdminLayout
      user={user}
      current="users"
      title="Users & roles"
      sub={isSuper
        ? "You are a super admin — sensitive roles (finance, safeguarding, super admin) can be granted."
        : "Sensitive roles (finance, safeguarding, super admin) require a super admin; every change is audit-logged with a reason."}
    >
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Roles</th>
              <th>Status</th>
              <th>Language</th>
              <th className="actions">Change role</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                  <br />
                  <span className="text-small text-muted">{r.email}</span>
                </td>
                <td>
                  {r.roles.map((ro) => (
                    <span key={ro} className={`chip ${ro.includes("admin") ? "chip-child-rights" : "chip-climate"}`} style={{ marginInlineEnd: "0.3rem" }}>
                      {ro}
                    </span>
                  ))}
                </td>
                <td><span className={`status-chip status-${r.status === "active" ? "published" : "archived"}`}>{r.status}</span></td>
                <td className="text-small">{r.preferredLanguage === "hi" ? "हिन्दी" : "English"}</td>
                <td className="actions">
                  <RoleActions userId={r.id} current={r.roles} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="help-text">Finance, safeguarding and user-admin are disjoint sensitive classes — one account holds at most one.</p>
    </AdminLayout>
  );
}
