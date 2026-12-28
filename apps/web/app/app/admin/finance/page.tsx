import { requireStaff } from "@core/auth/session";
import { can } from "@core/auth/permissions";
import { AdminLayout } from "@ui/admin-layout";
import { GateActions, RefundActions, ApproveRefundButton, ExpenseActions, ReconciliationButton } from "@ui/finance-actions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
  donationsGate, listPaymentOrders, listDonations, listReceipts, listRefunds, listExpenses,
  earmarkableProjects, projectUtilisation, REFUND_DUAL_CONTROL_THRESHOLD_PAISE,
} from "@core/repos/finance";

export const metadata: Metadata = { title: "Admin — Finance" };
export const dynamic = "force-dynamic";

const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

/** /app/admin/finance — finance console (docs/16 §3, docs/15 §6/§8/§10):
 *  gate state, payment orders, donations + receipts register, refunds with
 *  dual control, reconciliation, statutory export, expenses & utilisation. */
export default async function AdminFinancePage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const req = new Request("http://local", {
    headers: token ? { cookie: `maiterya_session=${token}` } : {},
  });
  const user = await requireStaff(req);
  if (!user) redirect("/login");
  if (!can(user, "donations.manage") && !can(user, "settings.manage")) {
    return (
      <AdminLayout user={user} current="finance" title="Finance" sub="Requires the finance or admin class.">
        <p className="form-error">Only the finance class (and admins for the gate) can access the finance console.</p>
      </AdminLayout>
    );
  }

  const gate = donationsGate();
  const orders = listPaymentOrders(30);
  const donations = listDonations(30);
  const receipts = listReceipts(30);
  const refunds = listRefunds(30);
  const expenses = listExpenses(15);
  const projects = earmarkableProjects();
  const utilisations = projects.map((p) => projectUtilisation(p.id)).filter(Boolean);

  return (
    <AdminLayout
      user={user}
      current="finance"
      title="Finance"
      sub="Donation machinery is dormant until the L-1 gate clears (docs/15 §1). All finance actions are audit-logged; donor identities are finance-class only."
      actions={
        <>
          <a className="btn btn-outline btn-sm" href={`/api/v1/admin/finance/export?year=${new Date().getFullYear()}`}>
            10BD/10BE CSV export
          </a>
          <Link className="btn btn-outline btn-sm" href="/app/admin/audit?action=donations">Finance audit trail</Link>
        </>
      }
    >
      {/* gate */}
      {can(user, "settings.manage") ? (
        <GateActions enabled={gate.enabled} />
      ) : (
        <div className="card">
          <h3>Donations gate <span className={`status-chip ${gate.enabled ? "status-ok" : "status-alert"}`}>{gate.enabled ? "enabled" : "dormant"}</span></h3>
          <p className="text-small">
            Gate changes are admin-class actions (settings.manage). Stored metadata:{" "}
            {gate.metadata ? `12AB ${gate.metadata.registration12ab.number} (to ${gate.metadata.registration12ab.validTo}), 80G ${gate.metadata.deduction80g?.number ?? "not verified"}.` : "none recorded."}
          </p>
        </div>
      )}

      {/* reconciliation */}
      <div className="card">
        <h3>Daily reconciliation</h3>
        <p className="text-small">
          Match gateway settlements ↔ payment orders ↔ donations (docs/15 §6). Zero unmatched is the acceptance target (FR-FIN-003).
        </p>
        <ReconciliationButton />
      </div>

      {/* orders */}
      <h2>Payment orders</h2>
      {orders.length === 0 ? (
        <div className="empty-state"><p>No orders yet — the machinery is live behind the gate.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Order</th><th>Donor</th><th>Amount</th><th>Purpose</th><th>Status</th><th>Created</th></tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="text-small">{o.id.slice(0, 8)}…</td>
                  <td>{o.donorName}</td>
                  <td>{inr(o.amountPaise)}</td>
                  <td className="text-small">{o.purpose}{o.projectId ? ` (${o.projectId})` : ""}</td>
                  <td><span className={`status-chip ${o.status === "paid" ? "status-ok" : o.status === "failed" ? "status-alert" : ""}`}>{o.status.replace(/_/g, " ")}</span></td>
                  <td className="text-small">{new Date(o.createdAt).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* donations */}
      <h2>Donations &amp; receipts</h2>
      {donations.length === 0 ? (
        <div className="empty-state"><p>No donations materialised yet (only verified paid orders create records).</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Receipt</th><th>Donor</th><th>Amount</th><th>80G</th><th>Status</th><th>Received</th></tr>
            </thead>
            <tbody>
              {donations.map((d) => (
                <tr key={d.id}>
                  <td><code>{d.receiptId ?? "—"}</code></td>
                  <td>{d.donorName}</td>
                  <td>{inr(d.amountPaise)}</td>
                  <td className="text-small">{d.is80gEligible ? "yes" : "no"}</td>
                  <td><span className={`status-chip ${d.status === "active" ? "status-ok" : "status-alert"}`}>{d.status}</span></td>
                  <td className="text-small">{new Date(d.receivedAt).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* receipts register */}
      <h2>Receipt register</h2>
      {receipts.length === 0 ? (
        <div className="empty-state"><p>No receipts issued yet — numbering is gap-free and sequential (MAI-RCPT-YYYY-NNNNNN).</p></div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Receipt no.</th><th>Amount</th><th>Issued</th><th>State</th></tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td><code>{r.id}</code></td>
                  <td>{inr(r.amountPaise)}</td>
                  <td className="text-small">{new Date(r.issuedAt).toLocaleDateString("en-IN")} by {r.issuedByName}</td>
                  <td className="text-small">{r.voidedAt ? `void — ${r.voidReason ?? ""}` : "valid"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* refunds */}
      <h2>Refunds</h2>
      <RefundActions thresholdPaise={REFUND_DUAL_CONTROL_THRESHOLD_PAISE} />
      {refunds.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Refund</th><th>Amount</th><th>Reason</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {refunds.map((r) => (
                <tr key={r.id}>
                  <td className="text-small">{r.donationId.slice(0, 8)}…</td>
                  <td>{inr(r.amountPaise)}</td>
                  <td className="text-small">{r.reason}</td>
                  <td><span className={`status-chip ${r.status === "executed" ? "status-ok" : r.status === "dead_letter" ? "status-alert" : ""}`}>{r.status.replace(/_/g, " ")}</span></td>
                  <td>{r.status === "recorded" ? <ApproveRefundButton refundId={r.id} /> : <span className="text-small">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state"><p>No refunds recorded.</p></div>
      )}

      {/* expenses & utilisation */}
      <h2>Expenses &amp; utilisation</h2>
      <ExpenseActions />
      {utilisations.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Project</th><th>Earmarked received</th><th>Spent</th><th>Balance</th></tr>
            </thead>
            <tbody>
              {utilisations.map((u) => (
                <tr key={u!.projectId}>
                  <td>{u!.title}</td>
                  <td>{inr(u!.receivedPaise)}</td>
                  <td>{inr(u!.spentPaise)}</td>
                  <td>{inr(u!.balancePaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {expenses.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Voucher</th><th>Amount</th><th>Category</th><th>Incurred</th><th>Recorded by</th></tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td>{e.voucherRef}</td>
                  <td>{inr(e.amountPaise)}</td>
                  <td className="text-small">{e.category}</td>
                  <td className="text-small">{e.incurredOn}</td>
                  <td className="text-small">{e.recordedByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state"><p>No expenses recorded yet.</p></div>
      )}
    </AdminLayout>
  );
}
