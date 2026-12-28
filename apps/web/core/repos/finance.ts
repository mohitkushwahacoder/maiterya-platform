import { randomUUID } from "node:crypto";
import { z } from "zod";
import { st } from "@db/client";
import type { AuthUser } from "../auth/permissions";
import { actorLabel, audit, notify } from "./platform";
import { paymentGateway, verifyWebhookSignature } from "./gateway";

/* ── Finance module (docs/15) — donation machinery, built DORMANT ──
   Every surface checks the `donations_enabled` gate first: pre-gate the
   payment APIs refuse with `not_enabled` and the public donate page stays an
   information page. Money is integer paise; INR only (foreign contributions
   rejected until L-4/FCRA). Invariants (docs/15 §3):
   - the browser redirect never marks success — only a signature-verified
     webhook plus a server-side re-fetch of the gateway order can;
   - every transition is idempotent (idempotency keys, event dedupe);
   - payment_orders ↔ donations stay 1:1;
   - the donation record materialises only from a verified paid order. ── */

const nowIso = () => new Date().toISOString();
export const DONATIONS_FLAG = "donations_enabled";

/** Amount bounds per order: ₹100 – ₹10,00,000 (docs/15 §1 "no vague asks" + gateway limits). */
export const MIN_AMOUNT_PAISE = 10_000;        // ₹100
export const MAX_AMOUNT_PAISE = 100_000_000;   // ₹10,00,000
/** Refunds at/above this amount need a second finance approver (docs/15 §5 dual control). */
export const REFUND_DUAL_CONTROL_THRESHOLD_PAISE = Number(process.env.REFUND_DUAL_CONTROL_THRESHOLD_PAISE ?? 2_500_000); // ₹25,000

/* ────────────────── gate (ADR-005: stored metadata) ────────────────── */

export const GateMetadataSchema = z.object({
  registration12ab: z.object({ number: z.string().min(4).max(40), validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  deduction80g: z.object({ number: z.string().min(4).max(40), validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).nullable(),
  gatewayKycCompleted: z.boolean(),
  bankVerified: z.boolean(),
  receiptWordingApproved: z.string().min(4).max(2000),
  approverName: z.string().min(2).max(120),
  bankTransferDetails: z.string().max(2000).nullable().optional(),
});
export type GateMetadata = z.infer<typeof GateMetadataSchema>;

export function donationsGate(): { enabled: boolean; metadata: GateMetadata | null; updatedAt: string | null } {
  const row = st(`SELECT enabled, gate_metadata AS gateMetadata, updated_at AS updatedAt FROM feature_flags WHERE key = ?`)
    .get(DONATIONS_FLAG) as { enabled: number; gateMetadata: string | null; updatedAt: string } | undefined;
  if (!row) return { enabled: false, metadata: null, updatedAt: null };
  let metadata: GateMetadata | null = null;
  try {
    metadata = row.gateMetadata ? GateMetadataSchema.parse(JSON.parse(row.gateMetadata)) : null;
  } catch {
    metadata = null;
  }
  return { enabled: row.enabled === 1, metadata, updatedAt: row.updatedAt };
}

/** L-1 completeness check: enabling requires every evidence field (docs/15 §1). */
function gateMetadataComplete(m: GateMetadata): boolean {
  return Boolean(
    m.registration12ab?.number && m.registration12ab?.validTo &&
    m.gatewayKycCompleted && m.bankVerified &&
    m.receiptWordingApproved?.trim() && m.approverName?.trim(),
  );
}

export function setDonationsGate(
  actor: AuthUser,
  enabled: boolean,
  metadata?: GateMetadata,
): { ok: true } | { ok: false; reason: string } {
  const existing = st(`SELECT gate_metadata FROM feature_flags WHERE key = ?`).get(DONATIONS_FLAG) as { gate_metadata: string | null } | undefined;
  if (enabled) {
    // enabling requires complete L-1 metadata — either passed in or already stored
    const candidate = metadata ?? (() => {
      try { return existing?.gate_metadata ? GateMetadataSchema.parse(JSON.parse(existing.gate_metadata)) : null; } catch { return null; }
    })();
    if (!candidate || !gateMetadataComplete(candidate)) {
      return { ok: false, reason: "L-1 gate metadata incomplete: 12AB registration, gateway KYC, bank verification, approved receipt wording and approver name are required before donations can be enabled." };
    }
  }
  st(
    `INSERT INTO feature_flags (key, enabled, gate_metadata, updated_by, updated_by_name, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET enabled = excluded.enabled, gate_metadata = excluded.gate_metadata,
       updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, updated_at = excluded.updated_at`,
  ).run(
    DONATIONS_FLAG, enabled ? 1 : 0, metadata ? JSON.stringify(metadata) : existing?.gate_metadata ?? null,
    actor.id, actorLabel(actor), nowIso(),
  );
  audit(actor, enabled ? "donations.gate.enable" : "donations.gate.disable", "feature_flag", DONATIONS_FLAG,
    `${actorLabel(actor)} set donations_enabled = ${enabled}${metadata ? " with stored L-1 gate metadata" : ""}`,
    { after: { enabled, metadataComplete: metadata ? gateMetadataComplete(metadata) : undefined } });
  return { ok: true };
}

/** Earmarkable projects for the donation purpose selector (docs/15 §1 sub-gate). */
export function earmarkableProjects(): { id: string; code: string; title: string; missionArea: string; stateName: string }[] {
  return st(`SELECT id, code, title, mission_area AS missionArea, state_name AS stateName
             FROM public_projects WHERE earmarkable = 1 AND status IN ('active','published')`).all() as never;
}

/* ────────────────── payment orders ────────────────── */

export type PaymentOrderStatus = "created" | "awaiting_payment" | "paid" | "failed" | "cancelled";

export interface PaymentOrder {
  id: string;
  idempotencyKey: string;
  userId: string | null;
  purpose: "general" | "project";
  projectId: string | null;
  amountPaise: number;
  currency: string;
  status: PaymentOrderStatus;
  gateway: string;
  gatewayOrderRef: string | null;
  donorName: string;
  donorEmail: string;
  donorPan: string | null;
  isForeignSource: boolean;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
}

/** Row shape as returned by ORDER_COLS (aliased camelCase). */
interface OrderRow {
  id: string; idempotencyKey: string; userId: string | null; purpose: string; projectId: string | null;
  amountPaise: number; currency: string; status: string; gateway: string; gatewayOrderRef: string | null;
  donorName: string; donorEmail: string; donorPan: string | null; isForeignSource: number;
  createdAt: string; updatedAt: string; paidAt: string | null;
}

const ORDER_COLS = `id, idempotency_key AS idempotencyKey, user_id AS userId, purpose, project_id AS projectId,
  amount_paise AS amountPaise, currency, status, gateway, gateway_order_ref AS gatewayOrderRef,
  donor_name AS donorName, donor_email AS donorEmail, donor_pan AS donorPan,
  is_foreign_source AS isForeignSource, created_at AS createdAt, updated_at AS updatedAt, paid_at AS paidAt`;

const rowToOrder = (r: OrderRow): PaymentOrder => ({
  id: r.id, idempotencyKey: r.idempotencyKey, userId: r.userId,
  purpose: r.purpose as PaymentOrder["purpose"], projectId: r.projectId,
  amountPaise: r.amountPaise, currency: r.currency, status: r.status as PaymentOrderStatus,
  gateway: r.gateway, gatewayOrderRef: r.gatewayOrderRef, donorName: r.donorName,
  donorEmail: r.donorEmail, donorPan: r.donorPan, isForeignSource: r.isForeignSource === 1,
  createdAt: r.createdAt, updatedAt: r.updatedAt, paidAt: r.paidAt,
});

export interface CreateOrderInput {
  idempotencyKey: string;
  purpose: "general" | "project";
  projectId?: string;
  amountPaise: number;
  currency: string;
  donorName: string;
  donorEmail: string;
  donorPan?: string;
}

export type CreateOrderResult =
  | { ok: true; order: PaymentOrder; checkoutUrl: string }
  | { ok: false; reason: "not_enabled" | "foreign_source_rejected" | "amount_out_of_range" | "not_earmarkable" | "duplicate_idempotency_conflict" };

export function createPaymentOrder(input: CreateOrderInput, actor: AuthUser | null): CreateOrderResult {
  const gate = donationsGate();
  if (!gate.enabled) return { ok: false, reason: "not_enabled" };
  if (input.currency !== "INR") return { ok: false, reason: "foreign_source_rejected" };
  if (!Number.isInteger(input.amountPaise) || input.amountPaise < MIN_AMOUNT_PAISE || input.amountPaise > MAX_AMOUNT_PAISE) {
    return { ok: false, reason: "amount_out_of_range" };
  }
  if (input.purpose === "project") {
    const project = input.projectId
      ? st(`SELECT earmarkable FROM public_projects WHERE id = ? AND status IN ('active','published')`).get(input.projectId) as { earmarkable: number } | undefined
      : undefined;
    if (!project || project.earmarkable !== 1) return { ok: false, reason: "not_earmarkable" };
  }

  // idempotency: same key returns the existing order untouched (docs/15 §3)
  const existing = st(`SELECT ${ORDER_COLS} FROM payment_orders WHERE idempotency_key = ?`)
    .get(input.idempotencyKey) as OrderRow | undefined;
  if (existing) {
    const order = rowToOrder(existing);
    // a replay with a different amount/purpose for the same key is a conflict, not a new order
    if (order.amountPaise !== input.amountPaise || order.purpose !== input.purpose) {
      return { ok: false, reason: "duplicate_idempotency_conflict" };
    }
    return { ok: true, order, checkoutUrl: `/donate/checkout?ref=${order.gatewayOrderRef ?? ""}` };
  }

  // server-side order creation with the gateway driver (docs/15 §3: server-side only)
  const gateway = paymentGateway();
  const id = randomUUID();
  const gatewayOrder = gateway.createOrder({ amountPaise: input.amountPaise, currency: "INR", receipt: id });
  const now = nowIso();
  st(
    `INSERT INTO payment_orders (id, idempotency_key, user_id, purpose, project_id, amount_paise, currency,
       status, gateway, gateway_order_ref, donor_name, donor_email, donor_pan, is_foreign_source, created_at, updated_at, paid_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'awaiting_payment', ?, ?, ?, ?, ?, 0, ?, ?, NULL)`,
  ).run(
    id, input.idempotencyKey, actor?.id ?? null, input.purpose, input.projectId ?? null,
    input.amountPaise, "INR", gateway.driver, gatewayOrder.ref,
    input.donorName, input.donorEmail.toLowerCase(), input.donorPan?.toUpperCase() ?? null, now, now,
  );
  const order = st(`SELECT ${ORDER_COLS} FROM payment_orders WHERE id = ?`).get(id) as OrderRow;
  audit(actor, "donations.order.create", "payment_order", id,
    `Payment order created: ₹${(input.amountPaise / 100).toLocaleString("en-IN")} for ${input.purpose}${input.projectId ? ` (${input.projectId})` : ""}`,
    { after: { amountPaise: input.amountPaise, purpose: input.purpose, gateway: gateway.driver, ref: gatewayOrder.ref } });
  return { ok: true, order: rowToOrder(order), checkoutUrl: gatewayOrder.checkoutUrl };
}

/** Public-safe status view for polling (docs/15 §3: status page never trusts the redirect). */
export function paymentOrderStatus(orderId: string): {
  id: string; status: PaymentOrderStatus; amountPaise: number; currency: string;
  purpose: string; projectId: string | null; createdAt: string; updatedAt: string; receiptNo: string | null;
} | null {
  const row = st(`SELECT ${ORDER_COLS} FROM payment_orders WHERE id = ?`).get(orderId) as OrderRow | undefined;
  if (!row) return null;
  const donation = st(`SELECT receipt_id AS receiptId FROM donations WHERE payment_order_id = ?`).get(orderId) as { receiptId: string | null } | undefined;
  return {
    id: row.id, status: row.status as PaymentOrderStatus, amountPaise: row.amountPaise, currency: row.currency,
    purpose: row.purpose, projectId: row.projectId, createdAt: row.createdAt, updatedAt: row.updatedAt,
    receiptNo: donation?.receiptId ?? null,
  };
}

export function listPaymentOrders(limit = 100): PaymentOrder[] {
  return (st(`SELECT ${ORDER_COLS} FROM payment_orders ORDER BY created_at DESC, rowid DESC LIMIT ?`)
    .all(limit) as OrderRow[]).map(rowToOrder);
}

/* ────────────────── webhook processing (docs/15 §3) ────────────────── */

export type WebhookOutcome =
  | "applied" | "duplicate" | "bad_signature" | "bad_payload" | "unknown_order"
  | "amount_mismatch" | "foreign_source" | "dead_letter" | "not_enabled";

export function processWebhook(rawBody: string, signature: string | null): { http: number; outcome: WebhookOutcome; eventId: string } {
  const signatureValid = verifyWebhookSignature(rawBody, signature);
  let payload: { eventId?: string; orderRef?: string; eventType?: string; amountPaise?: number; currency?: string } = {};
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    /* handled below via payload gaps */
  }
  const eventId = payload.eventId ?? `malformed-${randomUUID()}`;
  const orderRef = payload.orderRef ?? "";

  const recordEvent = (outcome: WebhookOutcome) => {
    st(
      `INSERT INTO gateway_events (id, event_id, gateway_order_ref, event_type, amount_paise, currency, signature_valid, outcome, received_at, processed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      randomUUID(), eventId, orderRef, payload.eventType ?? "malformed",
      payload.amountPaise ?? null, payload.currency ?? null, signatureValid ? 1 : 0, outcome, nowIso(), nowIso(),
    );
  };

  // dedupe FIRST, before signature validation: the event_id is the replay
  // guard for every outcome (an attacker replaying the same garbage event,
  // or the gateway retrying a bad-signed delivery, must be a no-op re-ack —
  // never a second row or a crash on the event_id uniqueness)
  if (payload.eventId) {
    const seen = st(`SELECT id FROM gateway_events WHERE event_id = ?`).get(payload.eventId) as { id: string } | undefined;
    if (seen) {
      // idempotent re-ack, no state change, no duplicate event row
      return { http: 200, outcome: "duplicate", eventId: payload.eventId };
    }
  }

  if (!signatureValid) {
    recordEvent("bad_signature");
    return { http: 401, outcome: "bad_signature", eventId };
  }
  if (!payload.eventId || !payload.orderRef || !payload.eventType) {
    recordEvent("bad_payload");
    return { http: 400, outcome: "bad_payload", eventId };
  }

  const orderRow = st(`SELECT ${ORDER_COLS} FROM payment_orders WHERE gateway_order_ref = ?`)
    .get(payload.orderRef) as OrderRow | undefined;
  if (!orderRow) {
    recordEvent("unknown_order");
    return { http: 200, outcome: "unknown_order", eventId: payload.eventId! };
  }
  const order = rowToOrder(orderRow);

  // the webhook body is advisory — re-fetch the authoritative state from the
  // gateway API before any state transition (docs/15 §3 invariant)
  const gw = paymentGateway();
  const fetched = gw.fetchOrder(payload.orderRef);
  if (!fetched) {
    recordEvent("dead_letter");
    return { http: 200, outcome: "dead_letter", eventId: payload.eventId! };
  }

  // pre-FCRA rule: gateway-reported foreign issuer never materialises a donation
  if (fetched.issuerCountry && fetched.issuerCountry !== "IN") {
    st(`UPDATE payment_orders SET status = 'failed', is_foreign_source = 1, updated_at = ? WHERE id = ?`).run(nowIso(), order.id);
    recordEvent("foreign_source");
    audit(null, "donations.webhook.foreign_source", "payment_order", order.id,
      `Foreign-issuer payment rejected pre-FCRA (issuer ${fetched.issuerCountry}); order failed`,
      { after: { orderRef: payload.orderRef, issuerCountry: fetched.issuerCountry } });
    return { http: 200, outcome: "foreign_source", eventId: payload.eventId! };
  }

  // amount+currency match against the re-fetched order — mismatch dead-letters
  if (fetched.amountPaise !== order.amountPaise || fetched.currency !== order.currency) {
    recordEvent("amount_mismatch");
    audit(null, "donations.webhook.amount_mismatch", "payment_order", order.id,
      `Webhook amount mismatch dead-lettered: expected ₹${order.amountPaise / 100} ${order.currency}, gateway reports ₹${fetched.amountPaise / 100} ${fetched.currency}`,
      { before: { amountPaise: order.amountPaise }, after: { gatewayAmountPaise: fetched.amountPaise } });
    return { http: 200, outcome: "amount_mismatch", eventId: payload.eventId! };
  }

  if (payload.eventType === "payment.failed" || fetched.status === "failed") {
    st(`UPDATE payment_orders SET status = 'failed', updated_at = ? WHERE id = ? AND status NOT IN ('paid','cancelled')`).run(nowIso(), order.id);
    recordEvent("applied");
    return { http: 200, outcome: "applied", eventId: payload.eventId! };
  }

  if (fetched.status === "paid" && order.status !== "paid") {
    markOrderPaid(order, fetched.amountPaise);
  } else if (order.status === "paid" && fetched.status === "paid") {
    // already materialised — idempotent re-ack
  }
  recordEvent("applied");
  return { http: 200, outcome: "applied", eventId: payload.eventId! };
}

/** Transition to paid + materialise donation & receipt exactly once. */
function markOrderPaid(order: PaymentOrder, verifiedAmountPaise: number): void {
  const now = nowIso();
  st(`UPDATE payment_orders SET status = 'paid', paid_at = ?, updated_at = ? WHERE id = ?`).run(now, now, order.id);

  // 1:1 guard: materialise the donation only if none exists yet
  const existingDonation = st(`SELECT id FROM donations WHERE payment_order_id = ?`).get(order.id) as { id: string } | undefined;
  if (existingDonation) return;

  const gate = donationsGate();
  const donationId = randomUUID();
  const receiptId = issueReceiptFor({
    donationId,
    amountPaise: verifiedAmountPaise,
    wording80g: gate.metadata?.deduction80g
      ? `Donations are eligible for deduction u/s 80G of the Income Tax Act, 1961 — Registration No. ${gate.metadata.deduction80g.number}, valid to ${gate.metadata.deduction80g.validTo}.`
      : null,
    issuedBy: "system",
    issuedByName: "Payment Gateway Webhook",
  });
  st(
    `INSERT INTO donations (id, payment_order_id, receipt_id, donor_user_id, donor_name, donor_email, donor_pan,
       amount_paise, currency, purpose, project_id, is_foreign_source, is_80g_eligible, received_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'active')`,
  ).run(
    donationId, order.id, receiptId, order.userId, order.donorName, order.donorEmail, order.donorPan,
    verifiedAmountPaise, order.currency, order.purpose, order.projectId,
    gate.metadata?.deduction80g ? 1 : 0, now,
  );
  audit(null, "donations.paid", "donation", donationId,
    `Donation materialised from verified paid order: ₹${(verifiedAmountPaise / 100).toLocaleString("en-IN")} (${order.purpose}${order.projectId ? `/${order.projectId}` : ""}), receipt ${receiptId}`,
    { after: { paymentOrderId: order.id, receiptId, amountPaise: verifiedAmountPaise, purpose: order.purpose } });
  // receipt issuance + thank-you email is a queued job in production; the
  // in-process store records the notification now (docs/15 §3: enqueue step)
  if (order.userId) {
    notify(order.userId, "donation_received",
      "Thank you for your donation",
      `Your donation of ₹${(verifiedAmountPaise / 100).toLocaleString("en-IN")} was received. Receipt ${receiptId} is available under My donations.`);
  }
}

/** Gap-free sequential receipt numbering (docs/15 §9: never reuse, void-reason only). */
function issueReceiptFor(input: { donationId: string; amountPaise: number; wording80g: string | null; issuedBy: string; issuedByName: string }): string {
  const year = new Date().getFullYear();
  const seq = ((st(`SELECT MAX(seq) AS m FROM receipts`).get() as { m: number | null }).m ?? 0) + 1;
  const id = `MAI-RCPT-${year}-${String(seq).padStart(6, "0")}`;
  st(
    `INSERT INTO receipts (id, seq, donation_id, amount_paise, wording_80g, issued_at, issued_by, issued_by_name, voided_at, void_reason, superseded_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL)`,
  ).run(id, seq, input.donationId, input.amountPaise, input.wording80g, nowIso(), input.issuedBy, input.issuedByName);
  return id;
}

/* ────────────────── donations & receipts views ────────────────── */

export interface DonationRecord {
  id: string;
  paymentOrderId: string;
  receiptId: string | null;
  donorUserId: string | null;
  donorName: string;
  donorEmail: string;
  donorPan: string | null;
  amountPaise: number;
  currency: string;
  purpose: string;
  projectId: string | null;
  isForeignSource: boolean;
  is80gEligible: boolean;
  receivedAt: string;
  status: "active" | "refunded";
}

const DONATION_COLS = `id, payment_order_id AS paymentOrderId, receipt_id AS receiptId, donor_user_id AS donorUserId,
  donor_name AS donorName, donor_email AS donorEmail, donor_pan AS donorPan, amount_paise AS amountPaise,
  currency, purpose, project_id AS projectId, is_foreign_source AS isForeignSource,
  is_80g_eligible AS is80gEligible, received_at AS receivedAt, status`;

/** SQLite returns 0/1 for the flag columns — normalise to booleans. */
type DonationRow = Omit<DonationRecord, "isForeignSource" | "is80gEligible" | "status"> & {
  isForeignSource: number;
  is80gEligible: number;
  status: string;
};
const rowToDonation = (r: DonationRow): DonationRecord => ({
  ...r,
  isForeignSource: r.isForeignSource === 1,
  is80gEligible: r.is80gEligible === 1,
  status: r.status === "refunded" ? "refunded" : "active",
});

export function listDonations(limit = 200): DonationRecord[] {
  return (st(`SELECT ${DONATION_COLS} FROM donations ORDER BY received_at DESC, rowid DESC LIMIT ?`)
    .all(limit) as DonationRow[]).map(rowToDonation);
}

/** Donor-side view: own donations only (PII boundary — donor sees own records). */
export function listDonationsForUser(userId: string): DonationRecord[] {
  return (st(`SELECT ${DONATION_COLS} FROM donations WHERE donor_user_id = ? ORDER BY received_at DESC, rowid DESC`)
    .all(userId) as DonationRow[]).map(rowToDonation);
}

export function donationForUser(userId: string, donationId: string): DonationRecord | null {
  const row = st(`SELECT ${DONATION_COLS} FROM donations WHERE donor_user_id = ? AND id = ?`)
    .get(userId, donationId) as DonationRow | undefined;
  return row ? rowToDonation(row) : null;
}

export interface ReceiptRecord {
  id: string;
  seq: number;
  donationId: string;
  amountPaise: number;
  wording80g: string | null;
  issuedAt: string;
  issuedByName: string;
  voidedAt: string | null;
  voidReason: string | null;
}

export function listReceipts(limit = 200): ReceiptRecord[] {
  return st(`SELECT id, seq, donation_id AS donationId, amount_paise AS amountPaise, wording_80g AS wording80g,
                    issued_at AS issuedAt, issued_by_name AS issuedByName, voided_at AS voidedAt, void_reason AS voidReason
             FROM receipts ORDER BY seq DESC LIMIT ?`).all(limit) as never;
}

/** Receipt + donation joined for the donor's PDF (own donations only). */
export function receiptForDonation(donationId: string): (ReceiptRecord & { donation: DonationRecord }) | null {
  const receipt = st(`SELECT id, seq, donation_id AS donationId, amount_paise AS amountPaise, wording_80g AS wording80g,
                             issued_at AS issuedAt, issued_by_name AS issuedByName, voided_at AS voidedAt, void_reason AS voidReason
                      FROM receipts WHERE donation_id = ?`).get(donationId) as ReceiptRecord | undefined;
  if (!receipt) return null;
  const donation = st(`SELECT ${DONATION_COLS} FROM donations WHERE id = ?`).get(donationId) as DonationRecord | undefined;
  if (!donation) return null;
  return { ...receipt, donation };
}

/* ────────────────── refunds (docs/15 §5) ────────────────── */

export interface RefundRecord {
  id: string;
  donationId: string;
  amountPaise: number;
  reason: string;
  status: "recorded" | "executed" | "dead_letter";
  recordedByName: string;
  recordedAt: string;
  secondApproverId: string | null;
  executedAt: string | null;
  gatewayRef: string | null;
  requiresSecondApproval: boolean;
}

const REFUND_COLS = `id, donation_id AS donationId, amount_paise AS amountPaise, reason, status,
  recorded_by_name AS recordedByName, recorded_at AS recordedAt, second_approver_id AS secondApproverId,
  executed_at AS executedAt, gateway_ref AS gatewayRef`;

export function listRefunds(limit = 100): RefundRecord[] {
  return st(`SELECT ${REFUND_COLS} FROM refunds ORDER BY recorded_at DESC, rowid DESC LIMIT ?`).all(limit) as never;
}

export type RecordRefundResult =
  | { ok: true; refund: RefundRecord; requiresSecondApproval: boolean }
  | { ok: false; reason: "not_found" | "not_active" | "exceeds_donation" | "gateway_failed" };

export function recordRefund(actor: AuthUser, donationId: string, amountPaise: number, reason: string): RecordRefundResult {
  const donation = st(`SELECT ${DONATION_COLS} FROM donations WHERE id = ?`).get(donationId) as DonationRecord | undefined;
  if (!donation) return { ok: false, reason: "not_found" };
  if (donation.status !== "active") return { ok: false, reason: "not_active" };
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > donation.amountPaise) {
    return { ok: false, reason: "exceeds_donation" };
  }

  const requiresSecondApproval = amountPaise >= REFUND_DUAL_CONTROL_THRESHOLD_PAISE;
  const id = randomUUID();
  const now = nowIso();
  st(
    `INSERT INTO refunds (id, donation_id, amount_paise, reason, status, recorded_by, recorded_by_name, recorded_at,
       second_approver_id, second_approved_at, executed_at, gateway_ref)
     VALUES (?, ?, ?, ?, 'recorded', ?, ?, ?, NULL, NULL, NULL, NULL)`,
  ).run(id, donationId, amountPaise, reason, actor.id, actorLabel(actor), now);

  if (requiresSecondApproval) {
    audit(actor, "donations.refund.record", "refund", id,
      `Refund of ₹${(amountPaise / 100).toLocaleString("en-IN")} recorded for donation ${donationId} — awaiting second finance approver (dual control)`,
      { after: { donationId, amountPaise, reason, dualControl: true } });
    return { ok: true, refund: refundById(id)!, requiresSecondApproval: true };
  }

  const executed = executeRefund(refundById(id)!, actor);
  if (!executed) {
    st(`UPDATE refunds SET status = 'dead_letter' WHERE id = ?`).run(id);
    return { ok: false, reason: "gateway_failed" };
  }
  return { ok: true, refund: refundById(id)!, requiresSecondApproval: false };
}

/** Second-approval path (dual control): a *different* finance user executes. */
export function approveRefund(actor: AuthUser, refundId: string):
  { ok: true; refund: RefundRecord } | { ok: false; reason: "not_found" | "not_pending" | "same_approver" | "gateway_failed" } {
  const refund = refundById(refundId);
  if (!refund) return { ok: false, reason: "not_found" };
  if (refund.status !== "recorded") return { ok: false, reason: "not_pending" };
  if (refund.recordedByName === actorLabel(actor) && sameRecorder(refund, actor)) return { ok: false, reason: "same_approver" };
  const executed = executeRefund({ ...refund, secondApproverId: actor.id }, actor);
  if (!executed) {
    st(`UPDATE refunds SET status = 'dead_letter' WHERE id = ?`).run(refundId);
    return { ok: false, reason: "gateway_failed" };
  }
  st(`UPDATE refunds SET second_approver_id = ?, second_approved_at = ? WHERE id = ?`).run(actor.id, nowIso(), refundId);
  return { ok: true, refund: refundById(refundId)! };
}

function sameRecorder(refund: RefundRecord, actor: AuthUser): boolean {
  const row = st(`SELECT recorded_by FROM refunds WHERE id = ?`).get(refund.id) as { recorded_by: string };
  return row.recorded_by === actor.id;
}

function refundById(id: string): RefundRecord | null {
  const r = st(`SELECT ${REFUND_COLS} FROM refunds WHERE id = ?`).get(id) as RefundRecord | undefined;
  if (!r) return null;
  return { ...r, requiresSecondApproval: false };
}

function executeRefund(refund: RefundRecord, actor: AuthUser): boolean {
  const donation = st(`SELECT ${DONATION_COLS} FROM donations WHERE id = ?`).get(refund.donationId) as DonationRecord | undefined;
  if (!donation) return false;
  const order = st(`SELECT ${ORDER_COLS} FROM payment_orders WHERE id = ?`).get(donation.paymentOrderId) as OrderRow | undefined;
  if (!order?.gatewayOrderRef) return false;

  const gw = paymentGateway();
  const result = gw.refund(order.gatewayOrderRef, refund.amountPaise);
  if (!result.ok) return false;

  const now = nowIso();
  st(`UPDATE refunds SET status = 'executed', executed_at = ?, gateway_ref = ? WHERE id = ?`)
    .run(now, result.gatewayRef, refund.id);

  // ledger correctness: receipt never deleted — marked refunded with cross-reference;
  // fully-refunded donations flip to 'refunded' (append-only records, docs/15 §5)
  st(`UPDATE receipts SET voided_at = ?, void_reason = ? WHERE donation_id = ? AND voided_at IS NULL`)
    .run(now, `refunded via ${refund.id}`, refund.donationId);
  const refundedTotal = totalRefundedPaise(refund.donationId);
  if (refundedTotal >= donation.amountPaise) {
    st(`UPDATE donations SET status = 'refunded' WHERE id = ?`).run(refund.donationId);
  }
  audit(actor, "donations.refund.execute", "refund", refund.id,
    `Refund of ₹${(refund.amountPaise / 100).toLocaleString("en-IN")} executed for donation ${refund.donationId} (gateway ${result.gatewayRef})`,
    { after: { donationId: refund.donationId, amountPaise: refund.amountPaise, gatewayRef: result.gatewayRef } });
  return true;
}

function totalRefundedPaise(donationId: string): number {
  const row = st(`SELECT COALESCE(SUM(amount_paise), 0) AS total FROM refunds WHERE donation_id = ? AND status = 'executed'`)
    .get(donationId) as { total: number };
  return row.total;
}

/* ────────────────── reconciliation (docs/15 §6) ────────────────── */

export interface ReconciliationSummary {
  paidOrders: number;
  donations: number;
  matchedPairs: number;
  unmatched: { kind: string; ref: string }[];
  executedRefunds: number;
  refundsExecutedPaise: number;
  appliedEvents: number;
  nonAppliedEvents: number;
  ranAt: string;
  zeroMatch: boolean;
}

/** Daily-match cross-check: paid orders ↔ donations ↔ applied gateway events. */
export function runReconciliation(actor: AuthUser | null): ReconciliationSummary {
  const paidOrders = st(`SELECT id FROM payment_orders WHERE status = 'paid'`).all() as { id: string }[];
  const donations = st(`SELECT id, payment_order_id AS paymentOrderId FROM donations`).all() as { id: string; paymentOrderId: string }[];
  const appliedEvents = st(`SELECT event_id AS eventId, gateway_order_ref AS ref FROM gateway_events WHERE outcome = 'applied'`).all() as { eventId: string; ref: string }[];
  const nonApplied = st(`SELECT COUNT(*) AS n FROM gateway_events WHERE outcome != 'applied'`).get() as { n: number };
  const executedRefunds = st(`SELECT COUNT(*) AS n, COALESCE(SUM(amount_paise),0) AS total FROM refunds WHERE status = 'executed'`)
    .get() as { n: number; total: number };

  const donationByOrder = new Map(donations.map((d) => [d.paymentOrderId, d.id]));
  const unmatched: { kind: string; ref: string }[] = [];
  let matchedPairs = 0;
  for (const order of paidOrders) {
    if (donationByOrder.has(order.id)) matchedPairs++;
    else unmatched.push({ kind: "paid_order_without_donation", ref: order.id });
  }
  for (const d of donations) {
    if (!paidOrders.some((o) => o.id === d.paymentOrderId)) {
      unmatched.push({ kind: "donation_without_paid_order", ref: d.id });
    }
  }
  // every applied event's order ref must point at a known order
  const allOrderRefs = st(`SELECT gateway_order_ref AS ref FROM payment_orders WHERE gateway_order_ref IS NOT NULL`).all() as { ref: string }[];
  const refSet = new Set(allOrderRefs.map((r) => r.ref));
  for (const e of appliedEvents) {
    if (!refSet.has(e.ref)) unmatched.push({ kind: "event_unknown_order_ref", ref: e.ref });
  }

  const summary: ReconciliationSummary = {
    paidOrders: paidOrders.length,
    donations: donations.length,
    matchedPairs,
    unmatched,
    executedRefunds: executedRefunds.n,
    refundsExecutedPaise: executedRefunds.total,
    appliedEvents: appliedEvents.length,
    nonAppliedEvents: nonApplied.n,
    ranAt: nowIso(),
    zeroMatch: unmatched.length === 0,
  };
  audit(actor, "reconciliation.run", "finance", "daily",
    `Reconciliation: ${matchedPairs} matched, ${unmatched.length} unmatched${summary.zeroMatch ? " (zero-match)" : " — ALERT"}`,
    { after: { ...summary } });
  return summary;
}

/* ────────────────── statutory export (10BD/10BE-shaped, docs/15 §8) ────────────────── */

/** CSV for the accountant: donor fields, amounts, dates, modes — 80G column. */
export function export10bd(year: number, actor: AuthUser): string {
  const rows = st(`SELECT d.received_at AS receivedAt, d.donor_name AS donorName, d.donor_email AS donorEmail,
                          d.donor_pan AS donorPan, d.amount_paise AS amountPaise, d.is_80g_eligible AS is80g,
                          r.id AS receiptId
                   FROM donations d LEFT JOIN receipts r ON r.donation_id = d.id
                   WHERE substr(d.received_at, 1, 4) = ?
                   ORDER BY d.received_at`).all(String(year)) as {
    receivedAt: string; donorName: string; donorEmail: string; donorPan: string | null;
    amountPaise: number; is80g: number; receiptId: string | null;
  }[];
  const esc = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    "receipt_no,date_of_donation,donor_name,donor_email,donor_pan,amount_inr,mode,80g_eligible",
    ...rows.map((r) =>
      [r.receiptId ?? "", r.receivedAt.slice(0, 10), esc(r.donorName), esc(r.donorEmail), esc(r.donorPan),
        (r.amountPaise / 100).toFixed(2), "online", r.is80g === 1 ? "yes" : "no"].join(",")),
  ];
  audit(actor, "finance.export.10bd", "finance", String(year),
    `10BD/10BE-shaped export for ${year}: ${rows.length} donation rows`,
    { after: { year, rows: rows.length } });
  return lines.join("\n") + "\n";
}

/* ────────────────── expenses & project utilisation (docs/15 §7) ────────────────── */

export interface ExpenseRecord {
  id: string;
  projectId: string | null;
  category: "programme" | "fees" | "other";
  amountPaise: number;
  voucherRef: string;
  incurredOn: string;
  note: string | null;
  recordedByName: string;
  recordedAt: string;
}

export function recordExpense(
  actor: AuthUser,
  input: { projectId?: string | null; category: "programme" | "fees" | "other"; amountPaise: number; voucherRef: string; incurredOn: string; note?: string },
): ExpenseRecord | { error: "bad_amount" } {
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) return { error: "bad_amount" };
  const id = randomUUID();
  st(`INSERT INTO expenses (id, project_id, category, amount_paise, voucher_ref, incurred_on, note, recorded_by, recorded_by_name, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, input.projectId ?? null, input.category, input.amountPaise, input.voucherRef, input.incurredOn,
      input.note ?? null, actor.id, actorLabel(actor), nowIso());
  audit(actor, "finance.expense.record", "expense", id,
    `Expense ₹${(input.amountPaise / 100).toLocaleString("en-IN")} (${input.category}) recorded against ${input.projectId ?? "general fund"}, voucher ${input.voucherRef}`,
    { after: { ...input } });
  return expenseById(id)!;
}

function expenseById(id: string): ExpenseRecord | null {
  return st(`SELECT id, project_id AS projectId, category, amount_paise AS amountPaise, voucher_ref AS voucherRef,
                    incurred_on AS incurredOn, note, recorded_by_name AS recordedByName, recorded_at AS recordedAt
             FROM expenses WHERE id = ?`).get(id) as ExpenseRecord | undefined ?? null;
}

export function listExpenses(limit = 200): ExpenseRecord[] {
  return st(`SELECT id, project_id AS projectId, category, amount_paise AS amountPaise, voucher_ref AS voucherRef,
                    incurred_on AS incurredOn, note, recorded_by_name AS recordedByName, recorded_at AS recordedAt
             FROM expenses ORDER BY recorded_at DESC, rowid DESC LIMIT ?`).all(limit) as never;
}

export interface UtilisationSummary {
  projectId: string;
  title: string;
  receivedPaise: number;   // earmarked donations (active)
  refundedPaise: number;
  spentPaise: number;      // programme-category expenses against the project
  balancePaise: number;
}

/** Project utilisation = earmarked funds received − recorded project expenditure (docs/15 §7). */
export function projectUtilisation(projectId: string): UtilisationSummary | null {
  const project = st(`SELECT title FROM public_projects WHERE id = ?`).get(projectId) as { title: string } | undefined;
  if (!project) return null;
  const received = st(`SELECT COALESCE(SUM(amount_paise),0) AS total FROM donations WHERE project_id = ? AND status = 'active'`)
    .get(projectId) as { total: number };
  const refunded = st(`SELECT COALESCE(SUM(r.amount_paise),0) AS total FROM refunds r
                       JOIN donations d ON d.id = r.donation_id
                       WHERE d.project_id = ? AND r.status = 'executed'`).get(projectId) as { total: number };
  const spent = st(`SELECT COALESCE(SUM(amount_paise),0) AS total FROM expenses WHERE project_id = ? AND category = 'programme'`)
    .get(projectId) as { total: number };
  return {
    projectId, title: project.title,
    receivedPaise: received.total, refundedPaise: refunded.total, spentPaise: spent.total,
    balancePaise: received.total - refunded.total - spent.total,
  };
}
