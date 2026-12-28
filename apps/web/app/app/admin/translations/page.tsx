import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { listTranslationRequests } from "@core/repos/translations";
import { ArticlesDemo } from "@core/repos/articles";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Translations" };
export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

/**
 * /app/admin/translations — translation workflow dashboard (docs/06 §3.4):
 * request → translate → review → publish for article HI counterparts.
 * Machine-assisted drafts are flagged; safety-critical content needs the
 * content_reviewer class to publish (checked in the API layer).
 */
export default async function AdminTranslationsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const req = new Request("http://local", {
    headers: token ? { cookie: `maiterya_session=${token}` } : {},
  });
  const user = await requireStaff(req);
  if (!user) redirect("/login");
  if (!consoleRoles(user)) {
    return (
      <section className="section">
        <div className="container narrow">
          <h1>Admin</h1>
          <p className="form-error">Your roles do not include admin console access. This attempt is logged.</p>
        </div>
      </section>
    );
  }
  const contentCapable = can(user, "content.draft");

  const [requests, articleRows] = await Promise.all([
    contentCapable ? Promise.resolve(listTranslationRequests()) : Promise.resolve([]),
    contentCapable ? articles.list() : Promise.resolve([]),
  ]);
  const byArticle = new Map(articleRows.map((a) => [a.id, a]));

  const counts = {
    requested: requests.filter((r) => r.status === "requested").length,
    inProgress: requests.filter((r) => r.status === "in_progress").length,
    reviewed: requests.filter((r) => r.status === "reviewed").length,
    published: requests.filter((r) => r.status === "published").length,
  };

  return (
    <AdminLayout user={user} current="translations" title="Translations"
      sub="Hindi counterpart workflow: request → translate → review → publish (docs/06 §3.4).">
      {!contentCapable ? (
        <p className="form-error">Your roles cannot manage content. This attempt is logged.</p>
      ) : (
        <>
          <div className="grid-2" style={{ marginBottom: "1.25rem" }}>
            <div className="card"><strong>{counts.requested}</strong> requested · <strong>{counts.inProgress}</strong> in progress</div>
            <div className="card"><strong>{counts.reviewed}</strong> reviewed · <strong>{counts.published}</strong> published</div>
          </div>

          <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Article</th>
                <th>Status</th>
                <th>Requested</th>
                <th>Machine-assisted</th>
                <th>Reviewer</th>
              </tr>
            </thead>
            <tbody>
              {requests.length === 0 ? (
                <tr><td colSpan={5} className="text-muted">No translation requests yet.</td></tr>
              ) : (
                requests.map((r) => {
                  const a = byArticle.get(r.articleId);
                  return (
                    <tr key={r.id}>
                      <td>
                        {a ? (
                          <Link href={`/app/admin/articles/${a.id}`} className="text-link">{a.title}</Link>
                        ) : (
                          <span className="text-muted">article {r.articleId.slice(0, 8)}</span>
                        )}
                        {a && a.safetyCritical ? <span className="status-chip status-alert"> safety-critical</span> : null}
                      </td>
                      <td><span className={`status-chip status-${r.status === "in_progress" ? "in_review" : r.status === "requested" ? "draft" : r.status === "reviewed" ? "approved" : "published"}`}>{r.status.replace(/_/g, " ")}</span></td>
                      <td>{new Date(r.requestedAt).toLocaleDateString("en-IN")}</td>
                      <td>{r.machineAssisted ? "yes (flagged)" : "no"}</td>
                      <td>{r.reviewerName ?? "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>

          <p className="text-small" style={{ marginTop: "1rem" }}>
            Workflow actions post to <code>/api/v1/admin/translations</code> (POST to request,
            PUT <code>?id=&amp;action=start|markTranslated|review|publish</code>). Machine-assisted
            translations are flagged and never publish safety-critical content without a human
            content_reviewer.
          </p>
        </>
      )}
    </AdminLayout>
  );
}
