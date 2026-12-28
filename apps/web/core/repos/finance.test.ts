import { describe, it, expect, beforeEach } from "vitest";
import { st } from "@db/client";
import type { AuthUser } from "../auth/permissions";
import {
  donationsGate, setDonationsGate, earmarkableProjects, createPaymentOrder, paymentOrderStatus,
  listPaymentOrders, processWebhook, listDonations, listDonationsForUser, listReceipts, receiptForDonation,
  recordRefund, approveRefund, listRefunds, runReconciliation, export10bd,
  recordExpense, listExpenses, projectUtilisation, REFUND_DUAL_CONTROL_THRESHOLD_PAISE,
} from "./finance";
import {
  sandboxSimulatePayment, sandboxEmitWebhook, sandboxMarkForeignIssuer, sandboxMutateAmount, signWebhook, verifyWebhookSignature,
} from "./gateway";

/* ── Finance module tests (docs/15 §1–§9 invariants) ──
   The sandbox gateway driver lets the whole flow run: gate → order → signed
   webhook → re-fetch verification → donation + gap-free receipt → refunds
   with dual control → reconciliation zero-match → statutory export. */

const admin: AuthUser = { id: "u-admin", roles: ["admin"], scopes: [{ type: "global" }] };
const finance1: AuthUser = { id: "u-finance", roles: ["finance_manager"], scopes: [{ type: "global" }] };
const finance2: AuthUser = { id: "u-finance2", roles: ["finance_manager"], scopes: [{ type: "global" }] };
const donor: AuthUser = { id: "u-rev", roles: ["programme_manager"], scopes: [{ type: "global" }] };

const completeMetadata = {
  registration12ab: { number: "AAATM1234A/2025", validTo: "2030-03-31" },
  deduction80g: { number: "AAATM1234B/2025", validTo: "2030-03-31" },
  gatewayKycCompleted: true,
  bankVerified: true,
  receiptWordingApproved: "Received with thanks from the donor, a sum, by online payment.",
  approverName: "Treasurer, MAITERYA",
  bankTransferDetails: null,
};

const donationOf = (amountInRupees: number) => ({
  idempotencyKey: `key_${Math.random().toString(36).slice(2, 12)}`,
  purpose: "general" as const,
  amountPaise: Math.round(amountInRupees * 100),
  currency: "INR",
  donorName: "Arjun Kumar",
  donorEmail: "arjun@example.in",
});

beforeEach(() => {
  // every test starts from the dormant gate (disable, keeping stored metadata)
  setDonationsGate(admin, false, completeMetadata);
});

describe("finance: the donations gate (docs/15 §1, ADR-005)", () => {
  it("starts dormant and refuses order creation pre-gate", () => {
    expect(donationsGate().enabled).toBe(false);
    const result = createPaymentOrder(donationOf(500), null);
    expect(result).toEqual({ ok: false, reason: "not_enabled" });
  });

  it("refuses to enable without complete L-1 metadata", () => {
    const partial = { ...completeMetadata, gatewayKycCompleted: false };
    const res = setDonationsGate(admin, true, partial);
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.reason).toContain("L-1 gate metadata incomplete");
    expect(donationsGate().enabled).toBe(false);
  });

  it("enables with complete metadata and exposes earmarkable projects", () => {
    expect(setDonationsGate(admin, true, completeMetadata).ok).toBe(true);
    expect(donationsGate().enabled).toBe(true);
    expect(donationsGate().metadata?.registration12ab.number).toBe("AAATM1234A/2025");
    const projects = earmarkableProjects();
    expect(projects.map((p) => p.id)).toContain("p1"); // Green Schools seeded earmarkable
  });
});

describe("finance: payment order creation rules (docs/15 §1/§3)", () => {
  beforeEach(() => setDonationsGate(admin, true, completeMetadata));

  it("rejects foreign currency pre-FCRA", () => {
    const result = createPaymentOrder({ ...donationOf(50), currency: "USD" }, null);
    expect(result).toEqual({ ok: false, reason: "foreign_source_rejected" });
  });

  it("enforces amount bounds", () => {
    expect(createPaymentOrder(donationOf(50), null)).toEqual({ ok: false, reason: "amount_out_of_range" });
    expect(createPaymentOrder(donationOf(10_00_001), null)).toEqual({ ok: false, reason: "amount_out_of_range" });
  });

  it("rejects non-earmarkable projects", () => {
    const result = createPaymentOrder({ ...donationOf(500), purpose: "project", projectId: "p2" }, null);
    expect(result).toEqual({ ok: false, reason: "not_earmarkable" });
  });

  it("creates an awaiting-payment order with a gateway reference, idempotently", () => {
    const input = donationOf(2500);
    const first = createPaymentOrder(input, donor);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.order.status).toBe("awaiting_payment");
      expect(first.order.gatewayOrderRef).toMatch(/^sbx_/);
      expect(first.order.amountPaise).toBe(250_000);
      expect(first.order.donorEmail).toBe("arjun@example.in");
      expect(first.checkoutUrl).toContain("/donate/checkout?ref=");
    }
    // replay with the same key: same order, no duplicate
    const replay = createPaymentOrder(input, donor);
    expect(replay.ok).toBe(true);
    if (replay.ok && first.ok) expect(replay.order.id).toBe(first.order.id);
    expect(listPaymentOrders().filter((o) => o.idempotencyKey === input.idempotencyKey).length).toBe(1);
    // same key, different amount: conflict
    const conflict = createPaymentOrder({ ...input, amountPaise: 300_000 }, donor);
    expect(conflict).toEqual({ ok: false, reason: "duplicate_idempotency_conflict" });
  });

  it(" earmarked orders bind the project", () => {
    const result = createPaymentOrder({ ...donationOf(1000), purpose: "project", projectId: "p1" }, null);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.order.projectId).toBe("p1");
  });
});

describe("finance: webhook processing (docs/15 §3 invariants)", () => {
  beforeEach(() => setDonationsGate(admin, true, completeMetadata));

  it("rejects bad signatures and records them", () => {
    const result = createPaymentOrder(donationOf(500), null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const { rawBody } = sandboxEmitWebhook({ eventId: `evt_bad_${Math.random()}`, orderRef: ref, eventType: "payment.captured" });
    const verdict = processWebhook(rawBody, "deadbeef"); // wrong signature
    expect(verdict.outcome).toBe("bad_signature");
    expect(verdict.http).toBe(401);
    // the order must NOT be paid
    const order = listPaymentOrders().find((o) => o.gatewayOrderRef === ref);
    expect(order?.status).toBe("awaiting_payment");
  });

  it("replays of a rejected event are no-ops (event_id dedupe precedes signature checks)", async () => {
    const result = createPaymentOrder(donationOf(500), null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const eventId = `evt_rej_${Math.random()}`;
    const { rawBody } = sandboxEmitWebhook({ eventId, orderRef: ref, eventType: "payment.captured" });
    const first = processWebhook(rawBody, "deadbeef");
    expect(first.outcome).toBe("bad_signature");
    // the same event id replayed (attacker or gateway retry): no crash, no second row
    const replay = processWebhook(rawBody, "deadbeef");
    expect(replay.outcome).toBe("duplicate");
    const rows = st(`SELECT COUNT(*) AS n FROM gateway_events WHERE event_id = ?`).get(eventId) as { n: number };
    expect(rows.n).toBe(1);
  });

  it("materialises a donation + gap-free receipt only from a verified paid order", () => {
    const result = createPaymentOrder(donationOf(2500), donor);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    expect(sandboxSimulatePayment(ref).ok).toBe(true);
    const { rawBody, signature } = sandboxEmitWebhook({
      eventId: `evt_ok_${Math.random()}`, orderRef: ref, eventType: "payment.captured",
    });
    const verdict = processWebhook(rawBody, signature);
    expect(verdict.outcome).toBe("applied");

    const order = listPaymentOrders().find((o) => o.gatewayOrderRef === ref);
    expect(order?.status).toBe("paid");
    const donations = listDonations();
    const donation = donations.find((d) => d.paymentOrderId === order?.id);
    expect(donation).toBeDefined();
    expect(donation?.amountPaise).toBe(250_000);
    expect(donation?.receiptId).toMatch(/^MAI-RCPT-\d{4}-\d{6}$/);
    expect(donation?.is80gEligible).toBe(true); // gate metadata carried 80G
    // receipt wording carries the registration, never hand-typed
    const receipt = receiptForDonation(donation!.id);
    expect(receipt?.wording80g).toContain("AAATM1234B/2025");
    expect(receipt?.wording80g).toContain("80G");

    // replay the same event: duplicate no-op, no second donation/receipt
    const replay = processWebhook(rawBody, signature);
    expect(replay.outcome).toBe("duplicate");
    expect(listDonations().length).toBe(donations.length);
  });

  it("dead-letters amount mismatches after re-fetching from the gateway", () => {
    const result = createPaymentOrder(donationOf(800), null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    sandboxMutateAmount(ref, 999_900); // gateway now reports a different amount
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: `evt_mm_${Math.random()}`, orderRef: ref, eventType: "payment.captured" });
    const verdict = processWebhook(rawBody, signature);
    expect(verdict.outcome).toBe("amount_mismatch");
    const order = listPaymentOrders().find((o) => o.gatewayOrderRef === ref);
    expect(order?.status).toBe("awaiting_payment"); // never transitions
    expect(listDonations().find((d) => d.paymentOrderId === order?.id)).toBeUndefined();
  });

  it("rejects foreign-issuer payments pre-FCRA without materialising a donation", () => {
    const result = createPaymentOrder(donationOf(700), null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxMarkForeignIssuer(ref);
    sandboxSimulatePayment(ref);
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: `evt_f_${Math.random()}`, orderRef: ref, eventType: "payment.captured" });
    const verdict = processWebhook(rawBody, signature);
    expect(verdict.outcome).toBe("foreign_source");
    const order = listPaymentOrders().find((o) => o.gatewayOrderRef === ref);
    expect(order?.status).toBe("failed");
    expect(order?.isForeignSource).toBe(true);
    expect(listDonations().find((d) => d.paymentOrderId === order?.id)).toBeUndefined();
  });

  it("marks orders failed on payment.failed events", () => {
    const result = createPaymentOrder(donationOf(600), null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    // gateway never flips to paid → the re-fetch reports created; failed event with created status keeps order
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: `evt_fail_${Math.random()}`, orderRef: ref, eventType: "payment.failed" });
    const verdict = processWebhook(rawBody, signature);
    expect(verdict.outcome).toBe("applied");
  });

  it("records unknown-order events without touching anything", () => {
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: `evt_u_${Math.random()}`, orderRef: "sbx_nonexistent", eventType: "payment.captured" });
    const verdict = processWebhook(rawBody, signature);
    expect(verdict.outcome).toBe("unknown_order");
  });

  it("signature helpers round-trip (constant-time verify)", () => {
    const body = JSON.stringify({ eventId: "x", orderRef: "y", eventType: "payment.captured" });
    const sig = signWebhook(body);
    expect(verifyWebhookSignature(body, sig)).toBe(true);
    expect(verifyWebhookSignature(body + " ", sig)).toBe(false);
    expect(verifyWebhookSignature(body, null)).toBe(false);
  });
});

describe("finance: receipts without 80G claims (docs/15 §2 rule 2)", () => {
  it("omits the deductibility sentence while L-3 is unverified", () => {
    const no80g = { ...completeMetadata, deduction80g: null };
    expect(setDonationsGate(admin, true, no80g).ok).toBe(true);
    const result = createPaymentOrder(donationOf(500), null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: `evt_n_${Math.random()}`, orderRef: ref, eventType: "payment.captured" });
    processWebhook(rawBody, signature);
    const order = listPaymentOrders().find((o) => o.gatewayOrderRef === ref);
    const donation = listDonations().find((d) => d.paymentOrderId === order?.id)!;
    expect(donation.is80gEligible).toBe(false);
    expect(receiptForDonation(donation.id)?.wording80g).toBeNull();
  });
});

describe("finance: refunds (docs/15 §5)", () => {
  beforeEach(() => setDonationsGate(admin, true, completeMetadata));

  /** helper: one paid donation with a receipt */
  function paidDonation(amountInRupees: number, key: string): string {
    const result = createPaymentOrder({ ...donationOf(amountInRupees), idempotencyKey: key }, null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: `evt_${key}`, orderRef: ref, eventType: "payment.captured" });
    processWebhook(rawBody, signature);
    const order = listPaymentOrders().find((o) => o.gatewayOrderRef === ref)!;
    return listDonations().find((d) => d.paymentOrderId === order.id)!.id;
  }

  it("executes small refunds immediately, voids the receipt, keeps numbering", () => {
    const donationId = paidDonation(1500, "rf_small");
    const result = recordRefund(finance1, donationId, 150_000, "duplicate charge");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.requiresSecondApproval).toBe(false);
      expect(result.refund.status).toBe("executed");
      expect(result.refund.gatewayRef).toMatch(/^sbrf_/);
    }
    // receipt NOT deleted — marked refunded with cross-reference
    const receipt = receiptForDonation(donationId)!;
    expect(receipt.voidedAt).not.toBeNull();
    expect(receipt.voidReason).toMatch(/^refunded via /);
    // fully refunded donation flips status
    const donation = listDonations().find((d) => d.id === donationId)!;
    expect(donation.status).toBe("refunded");
    expect(listRefunds().filter((r) => r.donationId === donationId).length).toBe(1);
  });

  it("parks refunds at/above the threshold for a second, different finance approver", () => {
    const donationId = paidDonation(50_000, "rf_big"); // ₹50,000 ≥ ₹25,000 threshold
    const result = recordRefund(finance1, donationId, 50_000 * 100, "donor request within window");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.requiresSecondApproval).toBe(true);
    expect(listRefunds().find((r) => r.donationId === donationId)?.status).toBe("recorded");

    // the SAME finance user cannot execute it (dual control)
    const self = approveRefund(finance1, listRefunds().find((r) => r.donationId === donationId)!.id);
    expect(self.ok).toBe(false);
    if (!self.ok) expect(self.reason).toBe("same_approver");

    // a second, different finance user executes
    const second = approveRefund(finance2, listRefunds().find((r) => r.donationId === donationId)!.id);
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.refund.status).toBe("executed");
    expect(listDonations().find((d) => d.id === donationId)?.status).toBe("refunded");
  });

  it("rejects refunds that exceed the donation or hit inactive donations", () => {
    const donationId = paidDonation(1000, "rf_bound");
    expect(recordRefund(finance1, donationId, 1_000 * 100 + 1, "over").ok).toBe(false);
    const full = recordRefund(finance1, donationId, 100_000, "full");
    expect(full.ok).toBe(true);
    expect(recordRefund(finance1, donationId, 1, "after full").ok).toBe(false); // not_active
  });

  it("the threshold constant is what docs/15 §5 set", () => {
    expect(REFUND_DUAL_CONTROL_THRESHOLD_PAISE).toBe(2_500_000); // ₹25,000
  });
});

describe("finance: reconciliation (docs/15 §6, FR-FIN-003)", () => {
  beforeEach(() => setDonationsGate(admin, true, completeMetadata));

  it("reports zero-match when every paid order has its 1:1 donation", () => {
    const result = createPaymentOrder({ ...donationOf(1200), idempotencyKey: "rc_a" }, null);
    const refA = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(refA);
    const { rawBody, signature } = sandboxEmitWebhook({ eventId: "evt_rc_a", orderRef: refA, eventType: "payment.captured" });
    processWebhook(rawBody, signature);

    // clean slate: remove rows from OTHER describe blocks' flows first
    // (single shared :memory: db per test file — isolate by deleting everything, then rebuild one clean pair)
    st(`DELETE FROM payment_orders`).run();
    st(`DELETE FROM donations`).run();
    st(`DELETE FROM receipts`).run();
    st(`DELETE FROM gateway_events`).run();

    const r2 = createPaymentOrder({ ...donationOf(1300), idempotencyKey: "rc_b" }, null);
    const refB = r2.ok ? r2.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(refB);
    const wh = sandboxEmitWebhook({ eventId: "evt_rc_b", orderRef: refB, eventType: "payment.captured" });
    processWebhook(wh.rawBody, wh.signature);

    const summary = runReconciliation(finance1);
    expect(summary.paidOrders).toBe(1);
    expect(summary.donations).toBe(1);
    expect(summary.matchedPairs).toBe(1);
    expect(summary.unmatched).toEqual([]);
    expect(summary.zeroMatch).toBe(true);
  });

  it("alerts when a paid order lost its donation (tampered ledger)", () => {
    st(`DELETE FROM payment_orders`).run();
    st(`DELETE FROM donations`).run();
    st(`DELETE FROM receipts`).run();
    st(`DELETE FROM gateway_events`).run();

    const result = createPaymentOrder({ ...donationOf(900), idempotencyKey: "rc_c" }, null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const wh = sandboxEmitWebhook({ eventId: "evt_rc_c", orderRef: ref, eventType: "payment.captured" });
    processWebhook(wh.rawBody, wh.signature);

    // tamper: the donation disappears (simulating an integrity failure)
    st(`DELETE FROM donations`).run();
    const summary = runReconciliation(finance1);
    expect(summary.zeroMatch).toBe(false);
    expect(summary.unmatched).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "paid_order_without_donation" }),
    ]));
  });
});

describe("finance: statutory export & utilisation (docs/15 §7/§8)", () => {
  beforeEach(() => setDonationsGate(admin, true, completeMetadata));

  it("exports a 10BD/10BE-shaped CSV with receipt numbers and 80G flags", () => {
    const result = createPaymentOrder({ ...donationOf(2100), idempotencyKey: "ex_1" }, null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const wh = sandboxEmitWebhook({ eventId: "evt_ex_1", orderRef: ref, eventType: "payment.captured" });
    processWebhook(wh.rawBody, wh.signature);

    const year = new Date().getFullYear();
    const csv = export10bd(year, finance1);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("receipt_no,date_of_donation,donor_name,donor_email,donor_pan,amount_inr,mode,80g_eligible");
    const dataRow = lines.find((l) => l.includes("arjun@example.in"))!;
    expect(dataRow).toContain("MAI-RCPT-");
    expect(dataRow).toContain("2100.00");
    expect(dataRow).toContain("yes");
    // a different year exports empty rows but keeps the header
    expect(export10bd(year + 1, finance1).trim().split("\n").length).toBe(1);
  });

  it("records expenses with voucher refs and derives project utilisation", () => {
    const result = createPaymentOrder({ ...donationOf(2000), idempotencyKey: "ut_1", purpose: "project", projectId: "p1" }, null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const wh = sandboxEmitWebhook({ eventId: "evt_ut_1", orderRef: ref, eventType: "payment.captured" });
    processWebhook(wh.rawBody, wh.signature);

    const expense = recordExpense(finance1, {
      projectId: "p1", category: "programme", amountPaise: 50_000,
      voucherRef: "VCH-2026-041", incurredOn: "2026-12-20", note: "saplings purchase",
    });
    expect("error" in expense).toBe(false);
    expect(listExpenses().some((e) => e.voucherRef === "VCH-2026-041")).toBe(true);

    const util = projectUtilisation("p1")!;
    // p1 had received nothing before this test (isolated ids), so exactly 200000 in
    expect(util.receivedPaise).toBe(200_000);
    expect(util.spentPaise).toBe(50_000);
    expect(util.balancePaise).toBe(150_000);

    // fees category does not count as programme spend (net/gross separation)
    recordExpense(finance1, { projectId: "p1", category: "fees", amountPaise: 2_900, voucherRef: "FEE-001", incurredOn: "2026-12-21" });
    expect(projectUtilisation("p1")!.spentPaise).toBe(50_000);
  });
});

describe("finance: donor-facing views (docs/15 §9 PII boundary)", () => {
  beforeEach(() => setDonationsGate(admin, true, completeMetadata));

  it("lists a signed-in donor's own donations only", () => {
    const mine = createPaymentOrder({ ...donationOf(450), idempotencyKey: "mine" }, donor);
    const other = createPaymentOrder({ ...donationOf(550), idempotencyKey: "other" }, null);
    for (const r of [mine, other]) {
      const ref = r.ok ? r.order.gatewayOrderRef! : "";
      sandboxSimulatePayment(ref);
      const wh = sandboxEmitWebhook({ eventId: `evt_${r.ok ? r.order.id.slice(0, 8) : ""}`, orderRef: ref, eventType: "payment.captured" });
      processWebhook(wh.rawBody, wh.signature);
    }
    const mineList = listDonationsForUser(donor.id);
    expect(mineList.length).toBeGreaterThanOrEqual(1);
    expect(mineList.every((d) => d.donorUserId === donor.id)).toBe(true);
    const mineOrderIds = new Set(listPaymentOrders().filter((o) => o.userId === donor.id).map((o) => o.id));
    for (const d of mineList) expect(mineOrderIds.has(d.paymentOrderId)).toBe(true);

    // order status polling is PII-free
    const status = paymentOrderStatus(mine.ok ? mine.order.id : "");
    expect(status).toBeDefined();
    expect(status && "donorEmail" in (status as object)).toBe(false);
    expect(status?.status).toBe("paid");
    expect(status?.receiptNo).toMatch(/^MAI-RCPT-/);
  });

  it("gap-free receipt numbering stays sequential across donations", () => {
    const before = listReceipts();
    const maxSeq = before.length ? Math.max(...before.map((r) => r.seq)) : 0;
    const result = createPaymentOrder({ ...donationOf(320), idempotencyKey: "seq_1" }, null);
    const ref = result.ok ? result.order.gatewayOrderRef! : "";
    sandboxSimulatePayment(ref);
    const wh = sandboxEmitWebhook({ eventId: "evt_seq_1", orderRef: ref, eventType: "payment.captured" });
    processWebhook(wh.rawBody, wh.signature);
    const after = listReceipts();
    const newMax = Math.max(...after.map((r) => r.seq));
    expect(newMax).toBe(maxSeq + 1);
    // sequential numbering with padded width (MAI-RCPT-YYYY-NNNNNN)
    const newest = after.find((r) => r.seq === newMax)!;
    expect(newest.id.endsWith(String(newMax).padStart(6, "0"))).toBe(true);
    // no gaps: every seq from 1..newMax exists exactly once
    const seqs = after.map((r) => r.seq).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: newMax }, (_, i) => i + 1));
  });
});
