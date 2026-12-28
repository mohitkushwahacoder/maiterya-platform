"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Finance console action components (docs/16 §3 finance view) ──
   Small, purpose-scoped client widgets: gate enable/disable with L-1
   metadata entry, refund recording + dual-control approval, expense entry,
   reconciliation run. Each posts to its admin API and refreshes the page. ── */

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const call = async (url: string, init: RequestInit, okText: (body: Record<string, unknown>) => string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, init);
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
      if (!res.ok) {
        setMsg({ ok: false, text: body.error?.message ?? "That action was not allowed." });
        return null;
      }
      setMsg({ ok: true, text: okText(body) });
      router.refresh();
      return body;
    } catch {
      setMsg({ ok: false, text: "Network error — please try again." });
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, msg, call };
}

const Status = ({ msg }: { msg: { ok: boolean; text: string } | null }) =>
  msg ? <p className={msg.ok ? "text-small" : "form-error"} role="status">{msg.text}</p> : null;

/* ── donations gate (settings.manage: admin/super_admin) ── */

export function GateActions({ enabled }: { enabled: boolean }) {
  const { busy, msg, call } = useAction();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    registration12abNumber: "AAATM1234A/2025",
    registration12abValidTo: "2030-03-31",
    deduction80gNumber: "",
    deduction80gValidTo: "",
    gatewayKycCompleted: true,
    bankVerified: true,
    receiptWordingApproved: "Received with thanks from {donor}, a sum of {amount} by online payment, for {purpose}.",
    approverName: "Treasurer, MAITERYA",
  });

  async function toggle(next: boolean) {
    if (next && !showForm) {
      setShowForm(true);
      return;
    }
    if (!next) {
      await call("/api/v1/admin/finance/gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      }, () => "Donations disabled — public donate page returns to the information state.");
      setShowForm(false);
      return;
    }
    await call("/api/v1/admin/finance/gate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enabled: true,
        metadata: {
          registration12ab: { number: form.registration12abNumber, validTo: form.registration12abValidTo },
          deduction80g: form.deduction80gNumber
            ? { number: form.deduction80gNumber, validTo: form.deduction80gValidTo }
            : null,
          gatewayKycCompleted: form.gatewayKycCompleted,
          bankVerified: form.bankVerified,
          receiptWordingApproved: form.receiptWordingApproved,
          approverName: form.approverName,
          bankTransferDetails: null,
        },
      }),
    }, () => "Donations enabled — L-1 metadata stored; the donate page and payment APIs are live.");
  }

  return (
    <div className="card">
      <h2>Donations gate <span className={`status-chip ${enabled ? "status-ok" : "status-alert"}`}>{enabled ? "enabled" : "dormant"}</span></h2>
      {enabled ? (
        <>
          <p className="text-small">
            Donation machinery is live. Disabling returns /donate to the honest information page
            and payment APIs to NOT_ENABLED — existing records stay intact.
          </p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void toggle(false)} disabled={busy}>
            {busy ? "…" : "Disable donations"}
          </button>
        </>
      ) : showForm ? (
        <form onSubmit={(e) => { e.preventDefault(); void toggle(true); }}>
          <p className="text-small">L-1 evidence required to enable (stored as gate metadata, ADR-005):</p>
          <div className="field-row">
            <div className="field">
              <label htmlFor="g-12ab">12AB registration no.</label>
              <input id="g-12ab" value={form.registration12abNumber} onChange={(e) => setForm({ ...form, registration12abNumber: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="g-12abv">Valid to</label>
              <input id="g-12abv" value={form.registration12abValidTo} onChange={(e) => setForm({ ...form, registration12abValidTo: e.target.value })} pattern="\d{4}-\d{2}-\d{2}" required />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="g-80g">80G registration no. (empty = not verified)</label>
              <input id="g-80g" value={form.deduction80gNumber} onChange={(e) => setForm({ ...form, deduction80gNumber: e.target.value })} placeholder="leave blank until L-3 verified" />
            </div>
            <div className="field">
              <label htmlFor="g-80gv">80G valid to</label>
              <input id="g-80gv" value={form.deduction80gValidTo} onChange={(e) => setForm({ ...form, deduction80gValidTo: e.target.value })} pattern="\d{4}-\d{2}-\d{2}" placeholder="2030-03-31" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="g-word">Approved receipt wording</label>
            <input id="g-word" value={form.receiptWordingApproved} onChange={(e) => setForm({ ...form, receiptWordingApproved: e.target.value })} required minLength={4} />
          </div>
          <div className="field">
            <label htmlFor="g-approver">Approver name</label>
            <input id="g-approver" value={form.approverName} onChange={(e) => setForm({ ...form, approverName: e.target.value })} required minLength={2} />
          </div>
          <label className="checkbox-label">
            <input type="checkbox" checked={form.gatewayKycCompleted} onChange={(e) => setForm({ ...form, gatewayKycCompleted: e.target.checked })} />{" "}
            Gateway KYC completed
          </label>
          <label className="checkbox-label">
            <input type="checkbox" checked={form.bankVerified} onChange={(e) => setForm({ ...form, bankVerified: e.target.checked })} />{" "}
            Bank account verified
          </label>
          <div className="admin-toolbar" style={{ margin: 0 }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "…" : "Enable donations"}</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-small">
            Donation machinery is built and dormant (docs/15 §1): payment APIs refuse with
            DONATIONS_NOT_ENABLED and /donate shows the information page.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void toggle(true)} disabled={busy}>
            Enable donations (L-1 metadata required)
          </button>
        </>
      )}
      <Status msg={msg} />
    </div>
  );
}

/* ── refund recording (donations.manage) + dual-control approval ── */

export function RefundActions({ thresholdPaise }: { thresholdPaise: number }) {
  const { busy, msg, call } = useAction();
  const [donationId, setDonationId] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  return (
    <div className="card">
      <h3>Record a refund</h3>
      <form onSubmit={(e) => {
        e.preventDefault();
        void call("/api/v1/admin/finance/refunds", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            donationId,
            amountInRupees: Number(amount),
            reason,
          }),
        }, (body) =>
          body.requiresSecondApproval
            ? `Recorded — awaiting second finance approver (≥ ₹${(thresholdPaise / 100).toLocaleString("en-IN")} dual control).`
            : "Refund executed on the gateway; receipt marked VOID.");
      }}>
        <div className="field">
          <label htmlFor="rf-donation">Donation ID</label>
          <input id="rf-donation" value={donationId} onChange={(e) => setDonationId(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="rf-amount">Amount (₹)</label>
          <input id="rf-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="rf-reason">Reason</label>
          <input id="rf-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={4} />
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "…" : "Record refund"}</button>
        <p className="text-small text-muted">
          Refunds ≥ ₹{(thresholdPaise / 100).toLocaleString("en-IN")} park for a second, different finance user to execute.
        </p>
        <Status msg={msg} />
      </form>
    </div>
  );
}

export function ApproveRefundButton({ refundId }: { refundId: string }) {
  const { busy, msg, call } = useAction();
  return (
    <span>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={busy}
        onClick={() => void call(`/api/v1/admin/finance/refunds/${encodeURIComponent(refundId)}`, { method: "POST" }, () => "Refund executed (second approval).")}
      >
        {busy ? "…" : "Approve & execute"}
      </button>
      <Status msg={msg} />
    </span>
  );
}

/* ── expense entry ── */

export function ExpenseActions() {
  const { busy, msg, call } = useAction();
  const [form, setForm] = useState({ projectId: "", category: "programme", amount: "", voucherRef: "", incurredOn: "", note: "" });

  return (
    <div className="card">
      <h3>Record an expense</h3>
      <form onSubmit={(e) => {
        e.preventDefault();
        void call("/api/v1/admin/finance/expenses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: form.projectId || null,
            category: form.category,
            amountInRupees: Number(form.amount),
            voucherRef: form.voucherRef,
            incurredOn: form.incurredOn,
            note: form.note,
          }),
        }, () => "Expense recorded with voucher reference.");
      }}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="ex-project">Project (blank = general fund)</label>
            <input id="ex-project" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} placeholder="p1" />
          </div>
          <div className="field">
            <label htmlFor="ex-cat">Category</label>
            <select id="ex-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="programme">programme</option>
              <option value="fees">gateway/bank fees</option>
              <option value="other">other</option>
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="ex-amount">Amount (₹)</label>
            <input id="ex-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="ex-voucher">Voucher reference</label>
            <input id="ex-voucher" value={form.voucherRef} onChange={(e) => setForm({ ...form, voucherRef: e.target.value })} required minLength={2} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="ex-date">Incurred on</label>
            <input id="ex-date" type="date" value={form.incurredOn} onChange={(e) => setForm({ ...form, incurredOn: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="ex-note">Note</label>
            <input id="ex-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? "…" : "Record expense"}</button>
        <Status msg={msg} />
      </form>
    </div>
  );
}

/* ── reconciliation run ── */

export function ReconciliationButton() {
  const { busy, msg, call } = useAction();
  const [summary, setSummary] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={busy}
        onClick={async () => {
          const body = await call("/api/v1/admin/finance/reconciliation", { method: "POST" }, () => "Reconciliation run complete.");
          if (body?.summary) {
            const s = body.summary as { matchedPairs: number; unmatched: unknown[]; executedRefunds: number };
            setSummary(`${s.matchedPairs} matched, ${s.unmatched.length} unmatched, ${s.executedRefunds} refunds executed — ${s.unmatched.length === 0 ? "zero match achieved (FR-FIN-003)" : "ALERT: unmatched rows"}`);
          }
        }}
      >
        {busy ? "Running…" : "Run daily reconciliation"}
      </button>
      {summary ? <p className="text-small">{summary}</p> : null}
      <Status msg={msg} />
    </div>
  );
}
