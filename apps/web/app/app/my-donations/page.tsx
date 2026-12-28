import { requireStaff } from "@core/auth/session";
import { listDonationsForUser } from "@core/repos/finance";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My Donations" };
export const dynamic = "force-dynamic";

/**
 * /app/my-donations — the signed-in donor's own donation history (docs/15 §3:
 * donor-side view of materialised donations with numbered receipts). Receipt
 * PDFs render from the same records; refunded donations show their status.
 */
export default async function MyDonationsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const req = new Request("http://local", {
    headers: token ? { cookie: `maiterya_session=${token}` } : {},
  });
  const user = await requireStaff(req);
  if (!user) redirect("/login");

  const donations = listDonationsForUser(user.id);

  return (
    <section className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/app">Workspace</Link> / My donations</p>
        <h1>My donations</h1>
        <p className="text-small">
          Donations you made while signed in appear here with their numbered receipts.
          Receipts are also emailed to the address used at donation.
        </p>

        {donations.length === 0 ? (
          <div className="empty-state">
            <p>No donations recorded against your account yet.</p>
            <p>
              If you donated while signed out, your receipt was emailed to you.{" "}
              <Link href="/donate" className="text-link">Donate →</Link>
            </p>
          </div>
        ) : (
          <ul className="event-list">
            {donations.map((d) => (
              <li key={d.id} className="card event-row">
                <div className="event-body">
                  <h2>{d.receiptId ?? "Receipt pending"}</h2>
                  <p className="event-venue">
                    ₹{(d.amountPaise / 100).toLocaleString("en-IN")} on{" "}
                    {new Date(d.receivedAt).toLocaleDateString("en-IN")} ·{" "}
                    {d.purpose === "general" ? "general fund" : `earmarked (${d.projectId})`}
                  </p>
                  <p className="text-small">
                    {d.is80gEligible ? "80G deduction eligible" : "Receipt without 80G claim"} ·{" "}
                    {d.status === "refunded" ? "refunded" : "active"}
                  </p>
                  {d.receiptId ? (
                    <p className="text-small">
                      <a
                        href={`/api/v1/users/me/donations/${d.id}/receipt`}
                        className="text-link"
                        target="_blank"
                        rel="noopener"
                      >
                        Download receipt PDF →
                      </a>
                    </p>
                  ) : null}
                  {d.status === "refunded" ? (
                    <span className="status-chip status-alert">refunded</span>
                  ) : (
                    <span className="status-chip status-ok">received</span>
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
