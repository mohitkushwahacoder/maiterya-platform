import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { listPrograms } from "@core/repos/programs";
import { ProgramManager } from "@ui/program-manager";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Programs" };
export const dynamic = "force-dynamic";

export default async function ProgramsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) redirect("/login");

  const isOps = user.roles.some((r) =>
    ["programme_manager", "admin", "super_admin", "district_coordinator", "state_coordinator", "partnership_manager"].includes(r));
  if (!isOps) {
    return (
      <>
        <div className="ws-page-head">
          <div><h1>Programs</h1></div>
        </div>
        <p className="ws-empty">Your roles do not include program management. Ask an NGO administrator if you need access.</p>
      </>
    );
  }

  const canManage = can(user, "project.create");
  const canPublish = can(user, "project.publish");
  const programs = listPrograms().map((p) => ({
    id: p.id, code: p.code, slug: p.slug, title: p.title, missionArea: p.missionArea,
    stateName: p.stateName, districtName: p.districtName, status: p.status,
    summary: p.summary, startedOn: p.startedOn,
  }));

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Programs & projects</h1>
          <p>Objectives, geography, lifecycle and status of every program — drafts are invisible to the public site.</p>
        </div>
      </div>
      <ProgramManager initial={programs} canManage={canManage} canPublish={canPublish} />
    </>
  );
}
