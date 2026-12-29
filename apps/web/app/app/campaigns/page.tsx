import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { listCampaigns } from "@core/repos/programs";
import { CampaignManager } from "@ui/campaign-manager";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Campaigns" };
export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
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
        <div className="ws-page-head"><div><h1>Campaigns</h1></div></div>
        <p className="ws-empty">Your roles do not include campaign management.</p>
      </>
    );
  }

  const canManage = can(user, "project.create");
  const canPublish = can(user, "project.publish");
  const campaigns = listCampaigns().map((c) => ({
    id: c.id, code: c.code, slug: c.slug, title: c.title, missionArea: c.missionArea,
    stateName: c.stateName, status: c.status, startsOn: c.startsOn, endsOn: c.endsOn,
    target: c.target, done: c.done, unit: c.unit,
  }));

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Campaigns</h1>
          <p>Awareness and action campaigns — public pages appear when a campaign goes active.</p>
        </div>
      </div>
      <CampaignManager initial={campaigns} canManage={canManage} canPublish={canPublish} />
    </>
  );
}
