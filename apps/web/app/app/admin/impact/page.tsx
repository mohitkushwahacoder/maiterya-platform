import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { listIndicators, listObservations, publicImpactSummary } from "@core/repos/platform";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { VerifyActions } from "@ui/verify-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Impact" };
export const dynamic = "force-dynamic";

export default async function AdminImpactPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");

  const [indicators, queue, verified] = await Promise.all([
    Promise.resolve(listIndicators()),
    Promise.resolve(listObservations("submitted")),
    Promise.resolve(publicImpactSummary()),
  ]);
  const nameOf = new Map(indicators.map((i) => [i.id, i.nameEn]));
  const canVerify = can(user, "impact.verify");

  return (
    <AdminLayout
      user={user}
      current="impact"
      title="Impact"
      sub="Indicators (versioned) → observations → verification → public aggregates. Only verified observations publish."
    >
      <h2>Indicator registry</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Indicator</th><th>Type</th><th>Unit</th><th>Version</th><th>Definition</th></tr>
          </thead>
          <tbody>
            {indicators.map((i) => (
              <tr key={i.id}>
                <td><strong>{i.nameEn}</strong><br /><span lang="hi" className="text-small">{i.nameHi}</span></td>
                <td><span className={`chip ${i.indicatorType === "outcome" ? "chip-child-rights" : "chip-climate"}`}>{i.indicatorType}</span></td>
                <td>{i.unit}</td>
                <td>v{i.version}</td>
                <td className="text-small" style={{ maxWidth: "40ch" }}>{i.definition}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Verification queue {canVerify ? "" : "(view only)"}</h2>
      {queue.length === 0 ? (
        <p className="text-small">No observations awaiting verification.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Indicator</th><th>Period</th><th>Value</th><th>Source</th><th className="actions">Decision</th></tr>
            </thead>
            <tbody>
              {queue.map((o) => (
                <tr key={o.id}>
                  <td>{nameOf.get(o.indicatorId) ?? o.indicatorId.slice(0, 8)}</td>
                  <td>{o.period}</td>
                  <td><strong>{o.value.toLocaleString("en-IN")}</strong></td>
                  <td className="text-small">{o.sourceRef}</td>
                  <td className="actions">
                    {canVerify ? <VerifyActions observationId={o.id} /> : <span className="text-small text-muted">needs impact.verify</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Published aggregates (public dashboard source)</h2>
      {verified.length === 0 ? (
        <p className="text-small">Nothing published yet — verify an observation above.</p>
      ) : (
        <ul className="card-list">
          {verified.map((a, i) => (
            <li key={i} className="card">
              <p className="project-meta"><span className="chip chip-climate">{a.indicator.indicatorType}</span>
                <span className="project-place">{a.period}</span></p>
              <h3 style={{ margin: "0.3rem 0" }}>{a.indicator.nameEn} · <span className="stat-inline">{a.value.toLocaleString("en-IN")} {a.indicator.unit}</span></h3>
              <p className="text-small">{a.indicator.definition}</p>
            </li>
          ))}
        </ul>
      )}
    </AdminLayout>
  );
}
