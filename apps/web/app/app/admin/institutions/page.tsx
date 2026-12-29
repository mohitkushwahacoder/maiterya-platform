import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import {
  listInstitutions,
  getInstitution,
  institutionLinks,
  institutionNotes,
  linkableProjects,
  csrUtilisationReport,
} from "@core/repos/institutions";
import { getState, getDistrict } from "@core/domain/geo";
import { AdminLayout, consoleRoles } from "@ui/admin-layout";
import { InstitutionCreateForm, InstitutionActions } from "@ui/institution-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Institutions" };
export const dynamic = "force-dynamic";

const TYPE_CHIP: Record<string, string> = {
  school: "chip-climate",
  college: "chip-climate",
  ngo: "chip-child-rights",
  corporate: "chip-child-rights",
  government: "chip-active",
};

const STATUS_CHIP: Record<string, string> = {
  active: "published",
  inactive: "returned",
  archived: "archived",
};

const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

/** Institution/partnership records (docs/06 §9 P1, docs/16 §3.7): registry,
 * engagement history, programme linkages and CSR utilisation reporting from
 * the same finance aggregates (docs/15 §7). */
export default async function AdminInstitutionsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!consoleRoles(user)) redirect("/app/admin");
  if (!can(user, "institution.manage")) {
    return (
      <AdminLayout user={user} current="institutions" title="Institutions" sub="Requires the institution.manage capability.">
        <p className="form-error">Institution records are managed by the partnership team.</p>
      </AdminLayout>
    );
  }

  const { id } = await searchParams;
  const rows = listInstitutions();
  const selected = id ? getInstitution(id) : undefined;
  const projects = linkableProjects();
  const report = selected ? csrUtilisationReport(selected.id) : null;
  const okReport = report && !("error" in report) ? report : null;
  const detail = selected
    ? {
        record: selected,
        links: institutionLinks(selected.id),
        notes: institutionNotes(selected.id),
      }
    : null;

  return (
    <AdminLayout
      user={user}
      current="institutions"
      title="Institutions & partnerships"
      sub="Partner registry with engagement history and programme linkages. CSR utilisation reports generate from the platform's finance aggregates — no donor identities appear on this surface."
    >
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>No institution records yet — create the first one below.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Institution</th>
                <th>Type</th>
                <th>Geography</th>
                <th>Contact</th>
                <th>Projects</th>
                <th>Status</th>
                <th className="actions">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const geo = `${getState(r.stateId)?.nameEn ?? r.stateId}${r.districtId ? ` · ${getDistrict(r.districtId)?.nameEn ?? r.districtId}` : ""}`;
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                      <br />
                      <span className="text-small text-muted">since {r.createdAt.slice(0, 10)}</span>
                    </td>
                    <td><span className={`chip ${TYPE_CHIP[r.institutionType] ?? "chip-active"}`}>{r.institutionType}</span></td>
                    <td className="text-small">{geo}</td>
                    <td>
                      <span className="text-small">{r.contactName}</span>
                      <br />
                      <span className="text-small text-muted">{r.contactEmail}</span>
                    </td>
                    <td className="text-small">{institutionLinks(r.id).length}</td>
                    <td><span className={`status-chip status-${STATUS_CHIP[r.status] ?? "archived"}`}>{r.status}</span></td>
                    <td className="actions">
                      <Link href={`/app/admin/institutions?id=${r.id}`} className="text-link">Open</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {detail && okReport ? (
        <section aria-labelledby="inst-detail" className="card" style={{ marginTop: "1.5rem" }}>
          <h2 id="inst-detail" style={{ marginTop: 0 }}>{detail.record.name}</h2>
          <p className="text-small text-muted" style={{ marginTop: 0 }}>
            {detail.record.institutionType} · {getState(detail.record.stateId)?.nameEn}
            {detail.record.districtId ? ` · ${getDistrict(detail.record.districtId)?.nameEn}` : ""} · recorded by {detail.record.createdByName}
          </p>

          {detail.links.length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <caption className="sr-only-label">Programme linkages and utilisation</caption>
                <thead>
                  <tr>
                    <th>Linked project</th>
                    <th>Linkage</th>
                    <th>Funds received</th>
                    <th>Utilised</th>
                    <th>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {okReport.projects.map((p) => (
                    <tr key={p.projectId}>
                      <td><strong>{p.title}</strong><br /><span className="text-small text-muted">{p.code}</span></td>
                      <td className="text-small">{detail.links.find((l) => l.projectId === p.projectId)?.linkageNote ?? "—"}</td>
                      <td className="text-small">{inr(p.receivedPaise)}</td>
                      <td className="text-small">{inr(p.spentPaise)}</td>
                      <td className="text-small">{inr(p.balancePaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-small">No programme links yet — link a project below to start utilisation reporting.</p>
          )}

          <h3>Engagement history</h3>
          {detail.notes.length === 0 ? (
            <p className="text-small">No notes yet.</p>
          ) : (
            <ul className="queue-list">
              {detail.notes.map((n) => (
                <li key={n.id}>
                  <strong>{n.authorName}</strong> <span className="text-small text-muted">— {n.at.slice(0, 16).replace("T", " ")}</span>
                  <br />
                  <span className="text-small">{n.note}</span>
                </li>
              ))}
            </ul>
          )}

          <div style={{ marginTop: "1rem" }}>
            <InstitutionActions
              institutionId={detail.record.id}
              status={detail.record.status}
              linkedProjectIds={detail.links.map((l) => l.projectId)}
              projects={projects}
            />
          </div>
        </section>
      ) : null}

      <section className="card" style={{ marginTop: "1.5rem" }}>
        <InstitutionCreateForm />
      </section>

      <p className="help-text">CSR utilisation figures come from the same finance aggregates the finance console computes (docs/15 §7 — one source of truth). Donations are dormant behind the L-1 gate, so figures move once donations activate.</p>
    </AdminLayout>
  );
}
