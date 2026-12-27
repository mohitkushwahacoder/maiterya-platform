import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { ArticlesDemo } from "@core/repos/articles";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Dashboard" };
export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

/** Admin console home (docs/16 §2): role-aware widget grid, counts only. */
export default async function AdminDashboardPage() {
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

  const [applications, enquiries, articleRows] = await Promise.all([
    can(user, "volunteer_application.review") ? repos().volunteerApplications.listAll() : Promise.resolve([]),
    can(user, "enquiry.manage") ? repos().enquiries.listAll() : Promise.resolve([]),
    can(user, "content.draft") ? articles.list() : Promise.resolve([]),
  ]);
  const impact = await repos().content.impactMetrics();
  const projects = await repos().content.listPublishedProjects();

  const byStatus = (s: string) => articleRows.filter((a) => a.status === s).length;

  return (
    <AdminLayout
      user={user}
      current="dashboard"
      title="Dashboard"
      sub="Overview of queues and content across the console."
    >
      <div className="grid-2 admin-widgets">
        <div className="card">
          <h2>Articles</h2>
          <p className="stat">{articleRows.length}</p>
          <p className="text-small">
            {byStatus("draft")} draft · {byStatus("in_review")} in review · {byStatus("published")} published
          </p>
          <p style={{ marginTop: "0.75rem" }}>
            <Link href="/app/admin/articles" className="btn btn-primary btn-sm">Manage articles</Link>
          </p>
        </div>
        <div className="card">
          <h2>Pending review queue</h2>
          <p className="stat">{byStatus("in_review") + byStatus("returned")}</p>
          <p className="text-small">articles waiting for a reviewer decision</p>
        </div>
        {can(user, "volunteer_application.review") ? (
          <div className="card">
            <h2>Volunteer applications</h2>
            <p className="stat">{applications.filter((a) => a.status === "submitted").length}</p>
            <p className="text-small">submitted and awaiting review</p>
          </div>
        ) : null}
        {can(user, "enquiry.manage") ? (
          <div className="card">
            <h2>Enquiries</h2>
            <p className="stat">{enquiries.length}</p>
            <p className="text-small">total enquiries (all types)</p>
          </div>
        ) : null}
        <div className="card">
          <h2>Active programmes</h2>
          <p className="stat">{projects.length}</p>
          <p className="text-small">published projects across both missions</p>
        </div>
        <div className="card">
          <h2>Impact snapshot</h2>
          <ul>
            {impact.slice(0, 3).map((m) => (
              <li key={m.key}>{m.nameEn}: {m.value.toLocaleString("en-IN")} {m.unit}</li>
            ))}
          </ul>
        </div>
      </div>
    </AdminLayout>
  );
}
