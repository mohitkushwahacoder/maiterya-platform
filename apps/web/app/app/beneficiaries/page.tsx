import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@core/auth/session";
import { listBeneficiaries, listPrograms } from "@core/repos/programs";
import { BeneficiaryManager } from "@ui/beneficiary-manager";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Beneficiaries" };
export const dynamic = "force-dynamic";

const VIEW_ROLES = [
  "programme_manager", "admin", "super_admin", "safeguarding_officer",
  "district_coordinator", "state_coordinator",
];

export default async function BeneficiariesPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) redirect("/login");

  if (!user.roles.some((r) => VIEW_ROLES.includes(r))) {
    return (
      <>
        <div className="ws-page-head"><div><h1>Beneficiaries</h1></div></div>
        <p className="ws-empty">
          Beneficiary records are restricted. Access requires a safeguarding-cleared role and is audit-logged.
        </p>
      </>
    );
  }

  const canRegister = user.roles.some((r) => ["programme_manager", "admin", "super_admin"].includes(r));
  const beneficiaries = listBeneficiaries(user);
  const programs = listPrograms()
    .filter((p) => ["published", "active", "completed"].includes(p.status))
    .map((p) => ({ id: p.id, title: p.title }));

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Beneficiaries</h1>
          <p>
            Restricted registry — coordinators see their geography only. We store age bands, not birthdates, and
            no public page ever exposes beneficiary identity (child-data protection, DPDP-aware design).
          </p>
        </div>
      </div>
      <BeneficiaryManager initial={beneficiaries} canRegister={canRegister} programs={programs} />
    </>
  );
}
