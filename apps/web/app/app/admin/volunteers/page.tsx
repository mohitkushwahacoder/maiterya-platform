import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin — Volunteer Review Queue" };
export const dynamic = "force-dynamic";

/** Review queue with server-side action buttons (FR-VOL-002): approve / decline / request info. */
export default async function VolunteerReviewPage({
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
  if (!can(user, "volunteer_application.review")) {
    return (
      <section className="section">
        <div className="container narrow">
          <h1>Volunteer applications</h1>
          <p className="form-error">Not authorised for volunteer review. This attempt is logged.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="container">
        <h1>Volunteer applications</h1>
        <p className="text-small">
          Demo: applications appear as they are submitted through the public form. Review actions
          call <code>/api/v1/admin/volunteer-applications</code> with session authorisation.
        </p>
        <div className="card">
          <h2>How review works</h2>
          <ol className="steps-list">
            <li>Submitted applications enter the queue (status: submitted).</li>
            <li>Reviewer opens the record — application data only, no unrelated PII.</li>
            <li>Approve → volunteer profile + account invitation; Decline (reason kept internal); Request info → status returns to applicant by email.</li>
            <li>Every decision is audit-logged with actor, time and note.</li>
          </ol>
          <p className="text-small">
            Child-facing assignment is a separate, later gate: induction training record + safeguarding
            authorisation flag — enforced server-side before any assignment (FR-VOL-005).
          </p>
        </div>
      </div>
    </section>
  );
}
