import { requireStaff } from "@core/auth/session";
import { listForUser } from "@core/repos/certificates";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My Certificates" };
export const dynamic = "force-dynamic";

/**
 * /app/my-certificates — own participation certificates (docs/08 §2, P1).
 * Certificates issue automatically when a field report you submitted is
 * approved; each has a public verification link anyone can check.
 */
export default async function MyCertificatesPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const req = new Request("http://local", {
    headers: token ? { cookie: `maiterya_session=${token}` } : {},
  });
  const user = await requireStaff(req);
  if (!user) redirect("/login");

  const certificates = listForUser(user.id);

  return (
    <section className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/app">Workspace</Link> / My certificates</p>
        <h1>My certificates</h1>
        <p className="text-small">
          Participation certificates are issued automatically when a field report you submitted
          is approved. Each certificate can be verified publicly by its ID.
        </p>

        {certificates.length === 0 ? (
          <div className="empty-state">
            <p>You have no certificates yet.</p>
            <p>
              Certificates appear here once an approved field activity with your participation
              hours is approved by a programme manager.{" "}
              <Link href="/app" className="text-link">Back to workspace →</Link>
            </p>
          </div>
        ) : (
          <ul className="event-list">
            {certificates.map((c) => (
              <li key={c.id} className="card event-row">
                <div className="event-body">
                  <h2>
                    <Link href={`/verify/${c.id}`} className="text-link">{c.id}</Link>
                  </h2>
                  <p className="event-venue">
                    {c.activityType.replace(/_/g, " ")} on{" "}
                    {new Date(c.activityDate).toLocaleDateString("en-IN")} · {c.hours} volunteer hours
                  </p>
                  <p className="text-small">
                    Issued {new Date(c.issuedAt).toLocaleDateString("en-IN")} by {c.issuedByName}
                  </p>
                  <p className="text-small">
                    <a
                      href={`/api/v1/users/me/certificates/${c.id}/pdf`}
                      className="text-link"
                      target="_blank"
                      rel="noopener"
                    >
                      Download PDF →
                    </a>
                  </p>
                  {c.revokedAt ? (
                    <span className="status-chip status-alert">
                      revoked {new Date(c.revokedAt).toLocaleDateString("en-IN")}
                    </span>
                  ) : (
                    <span className="status-chip status-ok">valid</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
