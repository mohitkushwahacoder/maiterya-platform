import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@core/auth/session";
import { listPrograms, listBeneficiaries } from "@core/repos/programs";
import { st } from "@db/client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

/* ── Reports & impact: filtered aggregates over real records, with CSV export.
   Donation totals are shown only to finance-class roles (docs/15 §9 donor PII).
   The export button downloads the same filtered aggregate as CSV. ── */

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; program?: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) redirect("/login");

  const sp = await searchParams;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : "1970-01-01";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : "2999-12-31";
  const programFilter = sp.program && sp.program !== "all" ? sp.program : null;

  const programs = listPrograms();
  const chosenProgram = programFilter ? programs.find((p) => p.id === programFilter) : null;

  // scope: coordinators report on their geography only
  const scopeStates = user.scopes
    .filter((s) => s.type === "state" || s.type === "district")
    .map((s) => s.ref?.split("-")[0])
    .filter(Boolean) as string[];
  const scoped = scopeStates.length > 0 && !user.roles.some((r) => ["programme_manager", "admin", "super_admin"].includes(r));
  const stateFilter = scoped ? ` AND fr.state_id IN (${scopeStates.map(() => "?").join(",")})` : "";
  const scopeParams = scoped ? scopeStates : [];

  const pFilter = programFilter ? " AND fr.project_id = ?" : "";
  const pParams = programFilter ? [programFilter] : [];

  const frParams = [...scopeParams, ...pParams];
  const aggregate = st(
    `SELECT COUNT(*) AS reports,
            CAST(COALESCE(SUM(fr.attendance_children), 0) AS INTEGER) AS children,
            CAST(COALESCE(SUM(fr.attendance_adults), 0) AS INTEGER) AS adults,
            CAST(COALESCE(SUM(fr.volunteer_hours), 0) AS INTEGER) AS hours
     FROM field_reports fr
     WHERE fr.status = 'approved' AND fr.activity_date BETWEEN ? AND ?${stateFilter}${pFilter}`,
  ).get(from, to, ...frParams) as { reports: number; children: number; adults: number; hours: number };

  const byProgram = st(
    `SELECT fr.project_id AS programId, COUNT(*) AS reports,
            CAST(COALESCE(SUM(fr.attendance_children), 0) AS INTEGER) AS children,
            CAST(COALESCE(SUM(fr.attendance_adults), 0) AS INTEGER) AS adults,
            CAST(COALESCE(SUM(fr.volunteer_hours), 0) AS INTEGER) AS hours
     FROM field_reports fr
     WHERE fr.status = 'approved' AND fr.activity_date BETWEEN ? AND ?${stateFilter}${pFilter}
     GROUP BY fr.project_id ORDER BY hours DESC`,
  ).all(from, to, ...frParams) as {
    programId: string; reports: number; children: number; adults: number; hours: number;
  }[];

  const isFinanceClass = user.roles.some((r) => ["finance_manager", "admin", "super_admin"].includes(r));
  const donationTotals = isFinanceClass
    ? (st(
        `SELECT COUNT(*) AS donations, CAST(COALESCE(SUM(amount_paise), 0) AS INTEGER) AS paise
         FROM donations WHERE status = 'active' AND received_at BETWEEN ? AND ?`,
      ).get(`${from}T00:00:00Z`, `${to}T23:59:59Z`) as { donations: number; paise: number })
    : null;

  const volunteerTotals = st(
    `SELECT COUNT(*) AS applications, SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved
     FROM volunteer_applications WHERE submitted_at BETWEEN ? AND ?`,
  ).get(`${from}T00:00:00Z`, `${to}T23:59:59Z`) as { applications: number; approved: number | null };

  const beneficiariesInProgram = programFilter
    ? (st(`SELECT COUNT(*) AS n FROM beneficiaries WHERE program_id = ?`).get(programFilter) as { n: number }).n
    : listBeneficiaries(user).length;

  // CSV export runs through /api/v1/reports/export (same filters, machine-readable)
  const csvHref = `/api/v1/reports/export?from=${from}&to=${to}${programFilter ? `&program=${programFilter}` : ""}`;

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Reports & impact</h1>
          <p>Aggregates from verified field data only — approved reports, real records, {scoped ? "your scope" : "whole organisation"}.</p>
        </div>
        <a className="btn btn-secondary btn-sm" href={csvHref}>Export CSV</a>
      </div>

      <form className="ws-filter" method="get" action="/app/reports">
        <div className="field">
          <label htmlFor="rf-from">From</label>
          <input id="rf-from" name="from" type="date" defaultValue={from === "1970-01-01" ? "" : from} />
        </div>
        <div className="field">
          <label htmlFor="rf-to">To</label>
          <input id="rf-to" name="to" type="date" defaultValue={to === "2999-12-31" ? "" : to} />
        </div>
        <div className="field">
          <label htmlFor="rf-program">Program</label>
          <select id="rf-program" name="program" defaultValue={programFilter ?? "all"}>
            <option value="all">All programs</option>
            {programs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn-primary btn-sm">Apply</button>
      </form>

      <div className="stat-grid">
        <div className="stat-card"><span className="stat-value">{aggregate.reports}</span><span className="stat-label">Approved field reports</span></div>
        <div className="stat-card"><span className="stat-value terra">{aggregate.children}</span><span className="stat-label">Children reached</span></div>
        <div className="stat-card"><span className="stat-value">{aggregate.adults}</span><span className="stat-label">Adults reached</span></div>
        <div className="stat-card"><span className="stat-value">{aggregate.hours}</span><span className="stat-label">Volunteer hours</span></div>
        <div className="stat-card"><span className="stat-value">{volunteerTotals.applications}</span><span className="stat-label">Volunteer applications (period)</span></div>
        <div className="stat-card"><span className="stat-value">{volunteerTotals.approved ?? 0}</span><span className="stat-label">Approved volunteers (period)</span></div>
        <div className="stat-card"><span className="stat-value">{beneficiariesInProgram}</span><span className="stat-label">Beneficiaries{chosenProgram ? ` in ${chosenProgram.title}` : ""}</span></div>
        {donationTotals ? (
          <div className="stat-card">
            <span className="stat-value">₹{(donationTotals.paise / 100).toLocaleString("en-IN")}</span>
            <span className="stat-label">Donations received (period)</span>
          </div>
        ) : null}
      </div>

      <div className="ws-panel">
        <h2>Program performance{chosenProgram ? ` — ${chosenProgram.title}` : ""}</h2>
        {byProgram.length === 0 ? (
          <p className="ws-empty">No approved field data in this window yet.</p>
        ) : (
          <table className="ws-table">
            <thead>
              <tr><th>Program</th><th>Reports</th><th>Children</th><th>Adults</th><th>Hours</th></tr>
            </thead>
            <tbody>
              {byProgram.map((r) => (
                <tr key={r.programId}>
                  <td>{programs.find((p) => p.id === r.programId)?.title ?? r.programId}</td>
                  <td>{r.reports}</td>
                  <td>{r.children}</td>
                  <td>{r.adults}</td>
                  <td>{r.hours}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="ws-panel">
        <h2>Environmental & child-welfare indicators</h2>
        <p className="text-small text-muted" style={{ marginTop: 0 }}>
          Indicator definitions and verification workflow live under Impact (admin console). This report only counts
          records that passed verification — no self-reported numbers.
        </p>
        <table className="ws-table">
          <thead><tr><th>Indicator source</th><th>Records in window</th></tr></thead>
          <tbody>
            <tr><td>Approved field reports</td><td>{aggregate.reports}</td></tr>
            <tr><td>Verified impact observations</td><td>{
              (st(`SELECT COUNT(*) AS n FROM observations WHERE submitted_at BETWEEN ? AND ? AND status = 'approved'`).get(`${from}T00:00:00Z`, `${to}T23:59:59Z`) as { n: number }).n
            }</td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
