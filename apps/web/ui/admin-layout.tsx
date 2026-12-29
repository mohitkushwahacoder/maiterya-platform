import Link from "next/link";
import type { ReactNode } from "react";
import type { AuthUser } from "@core/auth/permissions";
import { can } from "@core/auth/permissions";

/* ── Admin console chrome (docs/16 §2): persistent side nav + page header.
    Shown to staff with console access; every page still authorises itself. ── */

export function AdminLayout({
  user,
  current,
  title,
  sub,
  actions,
  children,
}: {
  user: AuthUser;
  current: string;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const canVolunteer = user.roles.some((r) =>
    ["district_coordinator", "state_coordinator", "programme_manager", "admin", "super_admin"].includes(r),
  );
  const canFieldReports = can(user, "field_report.submit") || can(user, "field_report.approve");
  const canConcern = user.roles.some((r) =>
    ["district_coordinator", "state_coordinator", "programme_manager", "admin", "super_admin"].includes(r),
  );
  const canContent = user.roles.some((r) =>
    ["content_editor", "content_reviewer", "programme_manager", "admin", "super_admin"].includes(r),
  );
  const nav = [
    { href: "/app/admin", label: "Dashboard", key: "dashboard" },
    ...(canFieldReports ? [{ href: "/app/admin/field-reports", label: "Field reports", key: "field-reports" }] : []),
    { href: "/app/admin/articles", label: "Articles", key: "articles" },
    ...(canContent ? [{ href: "/app/admin/translations", label: "Translations", key: "translations" }] : []),
    ...(canVolunteer ? [{ href: "/app/admin/volunteers", label: "Volunteers", key: "volunteers" }] : []),
    ...(canConcern ? [{ href: "/app/admin/concerns", label: "Concerns", key: "concerns" }] : []),
    ...(canVolunteer ? [{ href: "/app/admin/impact", label: "Impact", key: "impact" }] : []),
    ...(user.roles.some((r) => ["admin", "super_admin", "partnership_manager"].includes(r))
      ? [{ href: "/app/admin/enquiries", label: "Enquiries", key: "enquiries" }] : []),
    ...(can(user, "institution.manage")
      ? [{ href: "/app/admin/institutions", label: "Institutions", key: "institutions" }] : []),
    ...(can(user, "donations.manage") || user.roles.some((r) => ["admin", "super_admin"].includes(r))
      ? [{ href: "/app/admin/finance", label: "Finance", key: "finance" }] : []),
    ...(user.roles.some((r) => ["admin", "super_admin"].includes(r))
      ? [{ href: "/app/admin/users", label: "Users", key: "users" }] : []),
    ...(user.roles.some((r) => ["admin", "super_admin", "safeguarding_officer", "finance_manager"].includes(r))
      ? [{ href: "/app/admin/audit", label: "Audit trail", key: "audit" }] : []),
  ];

  return (
    <div className="section">
      <div className="container admin-layout">
        <aside className="admin-side">
          <p className="text-small text-muted" style={{ marginTop: 0 }}>Signed in</p>
          <p style={{ marginTop: 0, fontWeight: 700 }}>{user.roles.join(", ")}</p>
          <nav aria-label="Admin">
            {nav.map((n) => (
              <Link key={n.key} href={n.href} aria-current={current === n.key ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <p className="text-small" style={{ marginTop: "1.25rem" }}>
            <Link href="/app" className="text-link">← Workspace</Link>
          </p>
        </aside>
        <div>
          <div className="admin-head">
            <div>
              <h1 style={{ margin: 0 }}>{title}</h1>
              {sub ? <p className="text-small">{sub}</p> : null}
            </div>
            {actions ? <div className="admin-toolbar" style={{ margin: 0 }}>{actions}</div> : null}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Shared server-side gate for admin pages: returns the user or a redirect target. */
export function consoleRoles(user: AuthUser): boolean {
  return user.roles.some((r) =>
    [
      "admin", "super_admin", "programme_manager",
      "content_editor", "content_reviewer",
      // R5: coordinators run the geography-scoped queues (volunteers/concerns/
      // field reports) — every page still authorises itself by capability.
      "district_coordinator", "state_coordinator",
      // R5: institution records + enquiry queues (docs/06 §9)
      "partnership_manager",
      // audit trail access (nav offers it to these classes)
      "safeguarding_officer", "finance_manager",
    ].includes(r),
  );
}
