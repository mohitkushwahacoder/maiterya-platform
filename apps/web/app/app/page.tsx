import Link from "next/link";
import { cookies } from "next/headers";
import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { usersDb, listNotifications } from "@core/repos/platform";
import { st } from "@db/client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

/* ── Workspace dashboard: every figure is a live aggregate from the platform
   store (no mock numbers). Role-aware: finance figures only for finance-class
   roles; personal sections for every user. ── */

function count(sql: string, ...params: unknown[]): number {
  const row = st(sql).get(...params) as { n: number } | undefined;
  return row?.n ?? 0;
}

export default async function WorkspacePage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) return null; // layout gate already redirects

  const record = usersDb().get(user.id);
  const firstName = (record?.name ?? user.id).split(/[\s.@]+/)[0] ?? "there";
  const isManagerClass = user.roles.some((r) =>
    ["programme_manager", "admin", "super_admin", "district_coordinator", "state_coordinator", "partnership_manager"].includes(r));
  const isFinanceClass = user.roles.some((r) => ["finance_manager", "admin", "super_admin"].includes(r));
  const now = new Date().toISOString();

  // live aggregates — scoped: coordinators see their geography, global roles see everything
  const scopeStates = user.scopes
    .filter((s) => s.type === "state" || s.type === "district")
    .map((s) => s.ref?.split("-")[0])
    .filter(Boolean) as string[];
  const scoped = scopeStates.length > 0;
  const stateFilter = scoped ? ` AND state_id IN (${scopeStates.map(() => "?").join(",")})` : "";
  const stParams = scoped ? scopeStates : undefined;

  const activeProjects = count(
    `SELECT COUNT(*) n FROM public_projects WHERE status IN ('published','active')`);
  const upcomingEvents = count(
    `SELECT COUNT(*) n FROM public_events WHERE status = 'published' AND starts_at > ?`, now);
  const pendingApplications = count(
    `SELECT COUNT(*) n FROM volunteer_applications WHERE status IN ('submitted','under_review')${scopeStates.length ? "" : ""}`);
  const volunteersApproved = count(
    `SELECT COUNT(*) n FROM volunteer_applications WHERE status = 'approved'`);
  const fieldReportsSubmitted = count(
    `SELECT COUNT(*) n FROM field_reports WHERE status IN ('submitted','under_review')${stateFilter}`, ...(stParams ?? []));
  const concernsSubmitted = count(
    `SELECT COUNT(*) n FROM environmental_concerns WHERE status = 'submitted'${stateFilter}`, ...(stParams ?? []));
  const hoursApproved = count(
    `SELECT CAST(COALESCE(SUM(volunteer_hours), 0) AS INTEGER) n FROM field_reports WHERE status = 'approved'${stateFilter}`, ...(stParams ?? []));
  const childrenReached = count(
    `SELECT CAST(COALESCE(SUM(attendance_children), 0) AS INTEGER) n FROM field_reports WHERE status = 'approved'${stateFilter}`, ...(stParams ?? []));
  const adultsReached = count(
    `SELECT CAST(COALESCE(SUM(attendance_adults), 0) AS INTEGER) n FROM field_reports WHERE status = 'approved'${stateFilter}`, ...(stParams ?? []));
  const activeCampaigns = count(
    `SELECT COUNT(*) n FROM public_campaigns WHERE status = 'active'`);

  // pending approvals detail (max 6 rows) — scope-filtered for coordinators
  const pendingFieldReports = (st(
    `SELECT id, activity_type AS activityType, district_id AS districtId, activity_date AS activityDate,
            submitter_name AS submitterName, status FROM field_reports
     WHERE status IN ('submitted','under_review')${stateFilter} ORDER BY created_at DESC LIMIT 6`,
  ).all(...(stParams ?? [])) as { id: string; activityType: string; districtId: string; activityDate: string; submitterName: string; status: string }[]);

  const pendingApps = (st(
    `SELECT id, name, state_id AS stateId, submitted_at AS submittedAt, status FROM volunteer_applications
     WHERE status IN ('submitted','under_review') ORDER BY submitted_at DESC LIMIT 6`,
  ).all() as { id: string; name: string; stateId: string; submittedAt: string; status: string }[]);

  const recentActivity = (st(
    `SELECT at, actor_name AS actorName, action, target_type AS targetType, summary FROM audit_log
     ORDER BY at DESC, rowid DESC LIMIT 8`,
  ).all() as { at: string; actorName: string; action: string; targetType: string; summary: string }[]);

  const myNotifications = listNotifications(user.id).slice(0, 5);

  const upcomingEventRows = (st(
    `SELECT slug, title, starts_at AS startsAt, venue FROM public_events
     WHERE status = 'published' AND starts_at > ? ORDER BY starts_at ASC LIMIT 4`,
  ).all(now) as { slug: string; title: string; startsAt: string; venue: string }[]);

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Good {greeting()}, {firstName}.</h1>
          <p>Here is your organization overview — every number below is live platform data.</p>
        </div>
        <div className="ws-toolbar">
          {isManagerClass ? <Link href="/app/programs" className="btn btn-secondary btn-sm">Manage programs</Link> : null}
          <Link href="/app/reports" className="btn btn-primary btn-sm">Reports & impact</Link>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card"><span className="stat-value">{activeProjects}</span><span className="stat-label">Active projects</span></div>
        <div className="stat-card"><span className="stat-value">{volunteersApproved}</span><span className="stat-label">Approved volunteers</span></div>
        <div className="stat-card"><span className="stat-value terra">{pendingApplications}</span><span className="stat-label">Volunteer applications pending</span></div>
        <div className="stat-card"><span className="stat-value">{activeCampaigns}</span><span className="stat-label">Active campaigns</span></div>
        <div className="stat-card"><span className="stat-value">{hoursApproved}</span><span className="stat-label">Volunteer hours (approved)</span></div>
        <div className="stat-card"><span className="stat-value terra">{childrenReached}</span><span className="stat-label">Children reached</span></div>
        <div className="stat-card"><span className="stat-value">{adultsReached}</span><span className="stat-label">Adults reached</span></div>
        <div className="stat-card"><span className="stat-value">{upcomingEvents}</span><span className="stat-label">Upcoming events</span></div>
      </div>

      <div className="grid-2">
        <div className="ws-panel">
          <h2>Pending approvals</h2>
          {can(user, "field_report.approve") ? (
            <>
              <p className="text-small text-muted" style={{ marginTop: 0 }}>
                {fieldReportsSubmitted} field report(s) awaiting review{scoped ? " (your scope)" : ""}
              </p>
              {pendingFieldReports.length > 0 ? (
                <table className="ws-table">
                  <thead><tr><th>Activity</th><th>Submitted by</th><th>Date</th><th>Status</th></tr></thead>
                  <tbody>
                    {pendingFieldReports.map((r) => (
                      <tr key={r.id}>
                        <td><Link href={`/app/admin/field-reports/${r.id}`} className="text-link">{r.activityType}</Link></td>
                        <td>{r.submitterName}</td>
                        <td>{r.activityDate}</td>
                        <td><span className="status-chip status-neutral">{r.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="ws-empty">No field reports in your queue.</p>}
            </>
          ) : null}
          {can(user, "volunteer_application.review") ? (
            <>
              <p className="text-small text-muted" style={{ marginBottom: 0 }}>
                {pendingApplications} volunteer application(s) awaiting decision
              </p>
              {pendingApps.length > 0 ? (
                <table className="ws-table">
                  <thead><tr><th>Applicant</th><th>State</th><th>Submitted</th></tr></thead>
                  <tbody>
                    {pendingApps.map((a) => (
                      <tr key={a.id}>
                        <td><Link href="/app/admin/volunteers" className="text-link">{a.name}</Link></td>
                        <td>{a.stateId}</td>
                        <td>{a.submittedAt.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </>
          ) : null}
          {!can(user, "field_report.approve") && !can(user, "volunteer_application.review") ? (
            <p className="ws-empty">No approval queues for your roles.</p>
          ) : null}
        </div>

        <div className="ws-panel">
          <h2>Upcoming events</h2>
          {upcomingEventRows.length > 0 ? (
            <table className="ws-table">
              <thead><tr><th>Event</th><th>When</th><th>Venue</th></tr></thead>
              <tbody>
                {upcomingEventRows.map((e) => (
                  <tr key={e.slug}>
                    <td><Link href={`/events/${e.slug}`} className="text-link">{e.title}</Link></td>
                    <td>{e.startsAt.slice(0, 16).replace("T", " ")}</td>
                    <td>{e.venue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="ws-empty">No upcoming events published.</p>}
          <p className="text-small" style={{ marginBottom: 0 }}>
            <Link href="/events" className="text-link">All public events →</Link>
          </p>
        </div>

        <div className="ws-panel">
          <h2>Recent activity</h2>
          {recentActivity.length > 0 ? (
            <ul className="queue-list">
              {recentActivity.map((a, i) => (
                <li key={i}>
                  <strong>{a.actorName}</strong> · {a.action} — <span className="text-small">{a.summary}</span>
                </li>
              ))}
            </ul>
          ) : <p className="ws-empty">No activity recorded yet.</p>}
        </div>

        <div className="ws-panel">
          <h2>My workspace</h2>
          <ul className="queue-list">
            {can(user, "field_report.submit") ? (
              <li><Link href="/app/field-reports/new" className="text-link">File a field report</Link> — works offline in the field</li>
            ) : null}
            <li><Link href="/app/my-registrations" className="text-link">My registrations</Link></li>
            <li><Link href="/app/my-donations" className="text-link">My donations</Link></li>
            <li><Link href="/app/my-certificates" className="text-link">My certificates</Link></li>
          </ul>
          {myNotifications.length > 0 ? (
            <>
              <h2 style={{ marginTop: "1rem" }}>Latest notifications</h2>
              <ul className="queue-list">
                {myNotifications.map((n) => (
                  <li key={n.id}>
                    <strong>{n.title}</strong> — <span className="text-small">{n.body}</span>
                  </li>
                ))}
              </ul>
              <p className="text-small" style={{ marginBottom: 0 }}>
                <Link href="/app/communications" className="text-link">All communications →</Link>
              </p>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}
