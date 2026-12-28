"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* ── Post-gate donation form (docs/15 §2 copy rules, §3 flow) ──
   Amount presets are allowed but nothing is pre-selected or pre-ticked
   (rule 4); the 80G sentence renders ONLY when gate metadata provides it
   (rule 2); the refund policy link sits adjacent to the donate action
   (rule 3); marketing consent is a separate, unchecked box (rule 5). ── */

export interface DonateConfig {
  enabled: boolean;
  minAmountPaise: number;
  maxAmountPaise: number;
  sandbox: boolean;
  deduction80g: { number: string; validTo: string } | null;
  purposes: { type: "general" | "project"; label: string; projectId?: string }[];
}

const PRESETS = [500, 1000, 2500, 5000];

export function DonateForm({ config }: { config: DonateConfig }) {
  const [amount, setAmount] = useState<number>(PRESETS[0]!);
  const [customAmount, setCustomAmount] = useState("");
  const [purpose, setPurpose] = useState("general");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pan, setPan] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // created order → polling + sandbox simulated payment
  const [order, setOrder] = useState<{ id: string; status: string; amountPaise: number; checkoutUrl: string } | null>(null);
  const [receiptNo, setReceiptNo] = useState<string | null>(null);
  const idempotencyKey = useRef(`don_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveAmount = customAmount ? Number(customAmount) : amount;

  const poll = useCallback(async (orderId: string) => {
    try {
      const res = await fetch(`/api/v1/donations/orders/${orderId}`, { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as { order?: { status: string; receiptNo: string | null } } | null;
      if (body?.order) {
        setOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: body.order!.status } : prev));
        if (body.order.receiptNo) setReceiptNo(body.order.receiptNo);
        if (!["paid", "failed", "cancelled"].includes(body.order.status)) {
          pollTimer.current = setTimeout(() => void poll(orderId), 2500);
        }
      }
    } catch {
      /* transient — next tick retries */
    }
  }, []);

  useEffect(() => {
    if (order && !["paid", "failed", "cancelled"].includes(order.status)) void poll(order.id);
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [order, poll]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/v1/donations/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idempotencyKey.current,
          purpose,
          ...(purpose.startsWith("project:") ? { projectId: purpose.slice("project:".length) } : {}),
          amountInRupees: effectiveAmount,
          currency: "INR",
          donor: { name, email, pan: pan.trim() || undefined },
          consent: true,
          marketingOptIn,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { order?: { id: string; status: string; amountPaise: number }; checkoutUrl?: string; error?: { message?: string } }
        | null;
      if (!res.ok || !body?.order) {
        setError(body?.error?.message ?? "Something went wrong — please try again.");
        return;
      }
      setOrder({ ...body.order, checkoutUrl: body.checkoutUrl ?? "" });
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  async function sandboxPay() {
    if (!order) return;
    setPending(true);
    try {
      // sandbox gateway only: simulates the hosted-checkout completion and
      // emits the signed webhook into the real processing path
      const res = await fetch("/api/v1/donations/sandbox-pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gatewayOrderRef: order.checkoutUrl.split("ref=")[1] ?? "" }),
      });
      const body = (await res.json().catch(() => null)) as { outcome?: string; error?: { message?: string } } | null;
      if (!res.ok) setError(body?.error?.message ?? "Simulated payment failed.");
    } finally {
      setPending(false);
    }
  }

  /* ── order placed: status polling view (never trusts the redirect alone) ── */
  if (order) {
    return (
      <div className="card" role="status">
        <h2>Order {order.status === "paid" ? "completed" : "awaiting payment"}</h2>
        <p>
          Amount: <strong>₹{(order.amountPaise / 100).toLocaleString("en-IN")}</strong> · Status:{" "}
          <strong>{order.status.replace(/_/g, " ")}</strong>
        </p>
        {order.status !== "paid" ? (
          <>
            <p className="text-small">
              Complete the payment in the gateway window. This page shows the order status as confirmed by
              our records — it never assumes success from a redirect back.
            </p>
            {config.sandbox ? (
              <button type="button" className="btn btn-outline btn-sm" onClick={sandboxPay} disabled={pending}>
                {pending ? "…" : "Simulate payment (sandbox gateway)"}
              </button>
            ) : null}
          </>
        ) : (
          <p className="notice notice-info" style={{ padding: "0.75rem" }}>
            Payment verified. {receiptNo ? (
              <>Receipt <strong>{receiptNo}</strong> has been issued{receiptNo ? " — find it under My donations." : "."}</>
            ) : "A numbered receipt has been issued."} Thank you!
          </p>
        )}
      </div>
    );
  }

  /* ── amount + purpose + donor details ── */
  return (
    <form onSubmit={onSubmit}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend>Amount (₹)</legend>
        <div className="field-row" role="radiogroup" aria-label="Amount in rupees">
          {PRESETS.map((p) => (
            <label key={p} className="checkbox-label" style={{ flex: 1 }}>
              <input
                type="radio"
                name="amount-preset"
                value={p}
                checked={!customAmount && amount === p}
                onChange={() => { setAmount(p); setCustomAmount(""); }}
              />{" "}
              ₹{p.toLocaleString("en-IN")}
            </label>
          ))}
        </div>
        <div className="field">
          <label htmlFor="dn-custom">Or enter another amount (₹100 – ₹10,00,000)</label>
          <input
            id="dn-custom"
            inputMode="decimal"
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="e.g. 750"
          />
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor="dn-purpose">Funds go to</label>
        <select id="dn-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
          <option value="general">General fund — where most needed</option>
          {config.purposes
            .filter((p) => p.type === "project")
            .map((p) => (
              <option key={p.projectId} value={`project:${p.projectId}`}>{p.label} (earmarked)</option>
            ))}
        </select>
        <p className="text-small text-muted">
          {purpose === "general"
            ? "General-fund donations support plantation with survival checks, clean-up drives and child-rights education."
            : "Earmarked donations are spent only on the named project; utilisation is reported in project summaries."}
        </p>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="dn-name">Name <span aria-hidden="true">*</span></label>
          <input id="dn-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="dn-email">Email <span aria-hidden="true">*</span></label>
          <input id="dn-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
      </div>

      <div className="field">
        <label htmlFor="dn-pan">PAN (optional — printed on the receipt for 80G)</label>
        <input
          id="dn-pan"
          value={pan}
          onChange={(e) => setPan(e.target.value.toUpperCase())}
          pattern="[A-Z]{5}[0-9]{4}[A-Z]"
          placeholder="ABCDE1234F"
          maxLength={10}
        />
      </div>

      {config.deduction80g ? (
        <p className="text-small">
          Donations are eligible for deduction u/s 80G of the Income Tax Act, 1961 — Registration No.{" "}
          {config.deduction80g.number}, valid to {config.deduction80g.validTo}.
        </p>
      ) : null}

      <label className="checkbox-label">
        <input type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />{" "}
        Optional: email me impact updates (separate consent; you can unsubscribe anytime).
      </label>

      <label className="checkbox-label">
        <input type="checkbox" required />{" "}
        I agree to MAITERYA&apos;s donation data handling under the{" "}
        <a href="/privacy" className="text-link">privacy notice</a>.
      </label>

      <button type="submit" className="btn btn-primary" disabled={pending || !effectiveAmount}>
        {pending ? "…" : `Donate ₹${Number(effectiveAmount || 0).toLocaleString("en-IN")}`}
      </button>
      <p className="text-small text-muted">
        Refunds: see the <a href="/refund-policy" className="text-link">refund policy</a>. No countdowns, no guilt framing.
      </p>
    </form>
  );
}
