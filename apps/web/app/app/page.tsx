import Link from "next/link";
import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Workspace" };
export const dynamic = "force-dynamic";

/** Authenticated workspace (role-aware) — deep links re-authorised server-side (docs/16 §1). */
export default async function WorkspacePage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } })) : null;
  if (!user) redirect("/login");

  const reviewCapable = can(user, "volunteer_application.review");
  const applications = reviewCapable ? await repos().volunteerApplications.listAll() : [];
  const pendingCount = applications.filter((a) => a.status === "submitted" || a.status === "under_review").length;
  const canFileReports = can(user, "field_report.submit");

  return (
    <section className="section">
      <div className="container">
        <h1>Workspace</h1>
        <p className="text-small">
          Roles: {user.roles.join(", ")} · every action below is permission-checked server-side and audit-logged.
        </p>

        <div className="grid-2">
          <div className="card">
            <h2>Pending queue</h2>
            {reviewCapable ? (
              <p>{pendingCount} volunteer application(s) awaiting review.</p>
            ) : (
              <p className="text-muted">No queues for your roles.</p>
            )}
          </div>
          <div className="card">
            <h2>Impact</h2>
            <p>Verified aggregates appear on the public dashboard after approval.</p>
            <p><Link href="/impact" className="text-link">Public dashboard →</Link></p>
          </div>
          <div className="card">
            <h2>My activity</h2>
            <ul className="queue-list">
              {canFileReports ? (
                <li><Link href="/app/field-reports" className="text-link">My field reports</Link> <span className="text-small text-muted">— file and track field activity, works offline</span></li>
              ) : null}
              <li><Link href="/app/my-registrations" className="text-link">My registrations</Link></li>
              <li><Link href="/app/my-certificates" className="text-link">My certificates</Link></li>
              <li><Link href="/app/my-donations" className="text-link">My donations</Link></li>
            </ul>
            <p className="text-small">
              Certificates issue automatically when an approved field activity with your hours is approved.
              Donations made while signed in appear with their numbered receipts.
            </p>
          </div>
          {reviewCapable ? (
            <div className="card">
              <h2>Volunteer applications</h2>
              <ul className="queue-list">
                {applications.slice(0, 8).map((a) => (
                  <li key={a.id}>
                    <strong>{a.name}</strong> — <span className="status-chip status-neutral">{a.status}</span>
                  </li>
                ))}
              </ul>
              <p className="text-small">
                Approve/decline actions post to the admin API with permission checks (see
                <code> /api/v1/admin/volunteer-applications</code>).
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export async function generateStaticParams() {
  return []; // force-dynamic route
}
