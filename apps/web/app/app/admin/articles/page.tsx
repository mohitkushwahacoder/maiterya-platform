import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { ArticlesDemo, type ContentStatus } from "@core/repos/articles";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Articles" };
export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

const STATUS_LABEL: Record<ContentStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  returned: "Returned",
  approved: "Approved",
  scheduled: "Scheduled",
  published: "Published",
  archived: "Archived",
};

const FILTERS: { key: string; label: string; statuses?: ContentStatus[] }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts", statuses: ["draft", "returned"] },
  { key: "review", label: "In review", statuses: ["in_review"] },
  { key: "live", label: "Live", statuses: ["published"] },
  { key: "done", label: "Approved", statuses: ["approved", "scheduled"] },
];

export default async function AdminArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");

  const { f } = await searchParams;
  const filter = FILTERS.find((x) => x.key === f) ?? FILTERS[0]!;
  const all = await articles.list();
  const rows = filter.statuses ? all.filter((a) => filter.statuses!.includes(a.status)) : all;

  const canDraft = can(user, "content.draft");
  const canPublish = can(user, "content.publish");

  return (
    <AdminLayout
      user={user}
      current="articles"
      title="Articles"
      sub="Knowledge-centre articles — write, review and publish without touching code."
      actions={
        canDraft ? (
          <Link href="/app/admin/articles/new" className="btn btn-primary">
            + New article
          </Link>
        ) : null
      }
    >
      <div className="filter-bar" role="group" aria-label="Filter by status">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={`/app/admin/articles?f=${x.key}`}
            className="filter-chip"
            aria-pressed={filter.key === x.key}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No articles in this view yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Mission</th>
                <th>Status</th>
                <th>Updated</th>
                <th className="actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.title}</strong>
                    {a.safetyCritical ? (
                      <span className="status-chip status-warn" style={{ marginLeft: "0.5rem" }}>
                        safety-critical
                      </span>
                    ) : null}
                    <br />
                    <span className="text-small text-muted">/{a.slug}</span>
                  </td>
                  <td>{a.category}</td>
                  <td>
                    <span className={`chip ${a.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                      {a.missionArea === "climate" ? "Climate" : "Child Rights"}
                    </span>
                  </td>
                  <td>
                    <span className={`status-chip status-${a.status}`}>{STATUS_LABEL[a.status]}</span>
                  </td>
                  <td className="text-small">
                    {new Date(a.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                  </td>
                  <td className="actions">
                    <Link href={`/app/admin/articles/${a.id}`} className="btn btn-outline btn-sm">
                      {a.status === "draft" || a.status === "returned" ? "Edit" : "View"}
                    </Link>{" "}
                    {a.status === "published" ? (
                      <Link href={`/knowledge/${a.slug}`} className="btn btn-ghost btn-sm">
                        On site ↗
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="help-text">
        Workflow: Draft → In review → Approved → Published. Returned pieces go back to the writer.
        {canPublish ? " You can approve and publish." : " Approval requires a content reviewer or admin."}
      </p>
    </AdminLayout>
  );
}
