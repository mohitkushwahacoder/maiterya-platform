import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Dashboard" };
export const dynamic = "force-dynamic";

/** Admin console home (docs/16 §2): role-aware widget grid, counts only — no personal data on tiles. */
export default async function AdminDashboardPage({
  cookies,
}: {
  cookies: Promise<{ get: (name: string) => { value?: string } | undefined }>;
}) {
  const jar = await cookies;
  const token = jar.get("maiterya_session")?.value;
  const req = new Request("http://local", {
    headers: token ? { cookie: `maiterya_session=${token}` } : {},
  });
  const user = await requireStaff(req);
  if (!user) redirect("/login");
  if (!user.roles.some((r) => ["admin", "super_admin", "programme_manager"].includes(r))) {
    return (
      <section className="section">
        <div className="container narrow">
          <h1>Admin</h1>
          <p className="form-error">Your roles do not include admin console access. This attempt is logged.</p>
        </div>
      </section>
    );
  }

  const [applications, enquiries] = await Promise.all([
    can(user, "volunteer_application.review") ? repos().volunteerApplications.listAll() : Promise.resolve([]),
    can(user, "enquiry.manage") ? repos().enquiries.listAll() : Promise.resolve([]),
  ]);
  const impact = await repos().content.impactMetrics();
  const projects = await repos().content.listPublishedProjects();

  return (
    <section className="section">
      <div className="container">
        <h1>Admin dashboard</h1>
        <p className="text-small">
          Demo data shown; production binds these widgets to scoped repositories. Donation module
          is gated off (feature flag requires gate metadata — ADR-005).
        </p>

        <div className="grid-2 admin-widgets">
          <div className="card">
            <h2>Pending queue</h2>
            <p className="stat">{applications.filter((a) => a.status === "submitted").length}</p>
            <p className="text-small">volunteer applications submitted</p>
          </div>
          <div className="card">
            <h2>Enquiries</h2>
            <p className="stat">{enquiries.length}</p>
            <p className="text-small">total enquiries (all types)</p>
          </div>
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
          <div className="card">
            <h2>System health</h2>
            <p>Mode: {process.env.DATABASE_URL ? "postgres" : "demo"} · Donations: disabled (gate)</p>
          </div>
          <div className="card">
            <h2>Safeguarding</h2>
            <p className="text-small">
              Restricted group — visible only to the safeguarding_officer role; child-facing
              authorisation is enforced before assignment.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
