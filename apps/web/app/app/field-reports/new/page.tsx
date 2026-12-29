import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { repos } from "@core/repos/demo";
import { allowedGeoForScopes } from "@core/domain/geo";
import { FieldReportForm } from "@ui/field-report-form";
import { OutboxStatus } from "@ui/outbox-status";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "File a field report" };
export const dynamic = "force-dynamic";

/** New field report (docs/06 §6.1): the offline-capable capture form. Field
 * staff keep filing through connectivity gaps; submissions queue on the
 * device and submit when the network returns (R5 PWA evaluation, docs/17). */
export default async function NewFieldReportPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = await requireStaff(
    new Request("http://local", { headers: token ? { cookie: `maiterya_session=${token}` } : {} }),
  );
  if (!user) redirect("/login");
  if (!can(user, "field_report.submit")) redirect("/app");

  const projects = await repos().content.listPublishedProjects();
  const { states, districts } = allowedGeoForScopes(user.scopes);

  return (
    <section className="section">
      <div className="container narrow">
        <h1>File a field report</h1>
        <p className="text-small">
          Works offline: with no connection your report is saved on this device and submits
          automatically when you are back online.
        </p>
        <OutboxStatus />
        <div className="card" style={{ marginTop: "1.25rem" }}>
          <FieldReportForm
            mode="create"
            projects={projects.map((p) => ({ id: p.id, title: p.title }))}
            allowedStates={states.map((s) => ({ id: s.id, name: s.nameEn }))}
            allowedDistricts={districts.map((d) => ({ id: d.id, name: d.nameEn, stateId: d.stateId }))}
          />
        </div>
        <p className="text-small" style={{ marginTop: "1rem" }}>
          <Link href="/app/field-reports" className="text-link">← My field reports</Link> ·{" "}
          <Link href="/app" className="text-link">Workspace</Link>
        </p>
      </div>
    </section>
  );
}
