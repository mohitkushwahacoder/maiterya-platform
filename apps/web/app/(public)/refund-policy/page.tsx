import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Refund policy",
  description: "MAITERYA donation refund policy: windows, conditions and how to request a refund.",
};

/** Published refund policy (docs/15 §5: "refund policy text is a published
 *  page (pre-gate OK)"). Plain wording, no legal jargon. */
export default function RefundPolicyPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Donation refund policy</h1>

        <h2>When a refund can be requested</h2>
        <ul>
          <li>You changed your mind within <strong>7 days</strong> of the donation.</li>
          <li>The same amount was charged twice in error.</li>
          <li>A service commitment you earmarked funds for cannot be delivered.</li>
        </ul>

        <h2>How to request</h2>
        <p>
          Write to the team from the email used at donation, with the receipt number
          (printed on your receipt PDF). A finance team member records the refund request; the
          payment is returned to the original payment method.
        </p>

        <h2>Larger refunds</h2>
        <p>
          Refunds at or above a set amount need a second finance team member&apos;s approval
          before execution (dual control) — this protects donor money and the audit trail.
        </p>

        <h2>What happens to records</h2>
        <p>
          Receipts are never deleted. A refunded receipt is marked VOID with a reference to the
          refund, and the public registers keep their gap-free numbering. This is required for
          correct statutory reporting.
        </p>

        <h2>Processing time</h2>
        <p>
          Approved refunds are initiated within 5 working days; banks typically settle in
          another 5–7 working days.
        </p>
      </div>
    </section>
  );
}
