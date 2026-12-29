import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@core/auth/session";
import { can, type AuthUser } from "@core/auth/permissions";
import { usersDb, listNotifications } from "@core/repos/platform";
import { WorkspaceShell, type ShellNavGroups } from "@ui/workspace-shell";
import type { RoleKey } from "@core/domain/enums";

export const dynamic = "force-dynamic";

/* ── Authenticated area shell: one server-side auth gate for every /app page
   (each route still re-authorises its own capability). The sidebar is
   computed from the user's roles+scopes so only permitted modules appear. ── */

const has = (user: AuthUser, roles: RoleKey[]) => user.roles.some((r) => roles.includes(r));

/** Sidebar model — server-computed, permission-gated (docs/05 §4). */
function navFor(user: AuthUser): ShellNavGroups {
  const fieldReports =
    can(user, "field_report.submit") || can(user, "field_report.approve")
      ? [{ href: "/app/field-reports", label: "Field reports", icon: "clipboard" as const }]
      : [];

  const managerClass = (["programme_manager", "admin", "super_admin"] as RoleKey[]);
  const operationsClass = ([...managerClass, "district_coordinator", "state_coordinator", "partnership_manager"] as RoleKey[]);
  const isOps = has(user, operationsClass);

  const operations = [
    ...(isOps ? [{ href: "/app/programs", label: "Programs", icon: "leaf" as const }] : []),
    ...(isOps ? [{ href: "/app/campaigns", label: "Campaigns", icon: "megaphone" as const }] : []),
    ...(can(user, "volunteer_application.review")
      ? [{ href: "/app/admin/volunteers", label: "Volunteers", icon: "users" as const }]
      : []),
    ...(can(user, "child_facing.authorise") || isOps
      ? [{ href: "/app/beneficiaries", label: "Beneficiaries", icon: "child" as const }]
      : []),
    ...(can(user, "concern.review")
      ? [{ href: "/app/admin/concerns", label: "Concerns", icon: "alert" as const }]
      : []),
    ...(can(user, "institution.manage")
      ? [{ href: "/app/admin/institutions", label: "Institutions", icon: "building" as const }]
      : []),
    ...(can(user, "enquiry.manage")
      ? [{ href: "/app/admin/enquiries", label: "Enquiries", icon: "inbox" as const }]
      : []),
  ];

  const contentClass = (["content_editor", "content_reviewer", ...managerClass] as RoleKey[]);
  const content = [
    ...(has(user, contentClass) ? [{ href: "/app/admin/articles", label: "Articles", icon: "article" as const }] : []),
    ...(has(user, contentClass) ? [{ href: "/app/admin/translations", label: "Translations", icon: "translate" as const }] : []),
    ...(has(user, operationsClass) ? [{ href: "/app/admin/impact", label: "Impact", icon: "chart" as const }] : []),
  ];

  const finance = [
    ...(has(user, ["finance_manager", "admin", "super_admin"] as RoleKey[])
      ? [{ href: "/app/admin/finance", label: "Finance", icon: "wallet" as const }] : []),
    ...(has(user, operationsClass) || has(user, ["finance_manager"] as RoleKey[])
      ? [{ href: "/app/reports", label: "Reports", icon: "chart" as const }] : []),
  ];

  const admin = [
    ...(can(user, "users.manage")
      ? [{ href: "/app/admin/users", label: "Team & access", icon: "key" as const }] : []),
    ...(can(user, "audit.view")
      ? [{ href: "/app/admin/audit", label: "Audit trail", icon: "shield" as const }] : []),
    ...(has(user, ["admin", "super_admin"] as RoleKey[])
      ? [{ href: "/app/admin", label: "Admin console", icon: "dashboard" as const }] : []),
    { href: "/app/settings", label: "Settings", icon: "gear" as const },
  ];

  return {
    workspace: [
      { href: "/app", label: "Dashboard", icon: "dashboard" },
      ...fieldReports,
      { href: "/app/communications", label: "Communications", icon: "message" },
      { href: "/app/my-registrations", label: "My registrations", icon: "calendar-check" },
      { href: "/app/my-donations", label: "My donations", icon: "receipt" },
      { href: "/app/my-certificates", label: "My certificates", icon: "certificate" },
    ],
    operations,
    content,
    finance,
    admin,
  };
}

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) redirect("/login");

  const record = usersDb().get(user.id);
  const profile = record
    ? { name: record.name, email: record.email, roles: record.roles }
    : { name: user.id, email: "", roles: user.roles as string[] };
  const unread = listNotifications(user.id).filter((n) => !n.read).length;

  return (
    <WorkspaceShell nav={navFor(user)} user={profile} unread={unread}>
      {children}
    </WorkspaceShell>
  );
}
