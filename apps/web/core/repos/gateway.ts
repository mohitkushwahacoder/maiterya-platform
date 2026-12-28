import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/* ── Payment gateway driver seam (docs/15 §3, docs/12 §4) ──
   One interface, pluggable drivers. The default `sandbox` driver simulates a
   domestic INR gateway in-process so the whole donation machinery — order
   creation, signed webhook, server-side re-verification, refunds — can be
   exercised end-to-end before a production gateway (razorpay/…) is attached
   at the same seams. Invariants it preserves:

   1. The browser redirect never marks success; only the webhook + a
      re-fetch from the gateway API can (docs/15 §3 invariant).
   2. Webhooks carry an HMAC-SHA256 signature over the raw body; the secret
      lives server-side (PAYMENT_WEBHOOK_SECRET).
   3. The re-fetch is authoritative for status/amount — the webhook's own
      amount fields are advisory only. ── */

export interface GatewayOrderStatus {
  ref: string;
  /** the gateway's authoritative view, always re-fetched server-side */
  status: "created" | "paid" | "failed" | "refunded";
  amountPaise: number;
  currency: string;
  /** issuer country the gateway reports (ISO 3166-1 alpha-2) */
  issuerCountry?: string;
}

export interface PaymentGateway {
  readonly driver: string;
  /** Server-side order creation; returns the checkout handle for the browser. */
  createOrder(input: { amountPaise: number; currency: string; receipt: string }): GatewayOrderStatus & { checkoutUrl: string };
  /** Re-fetch order state from the gateway API — the source of truth. */
  fetchOrder(ref: string): GatewayOrderStatus | null;
  /** Refund execution on the gateway; returns the gateway's refund reference. */
  refund(ref: string, amountPaise: number): { ok: boolean; gatewayRef: string };
}

/* ── Sandbox driver ── */

interface SandboxOrder {
  ref: string;
  amountPaise: number;
  currency: string;
  status: GatewayOrderStatus["status"];
  issuerCountry: string;
}

const sandboxOrders = new Map<string, SandboxOrder>();

export const sandboxGateway: PaymentGateway = {
  driver: "sandbox",
  createOrder({ amountPaise, currency }) {
    const ref = "sbx_" + randomUUID().replace(/-/g, "").slice(0, 20);
    const order: SandboxOrder = { ref, amountPaise, currency, status: "created", issuerCountry: "IN" };
    sandboxOrders.set(ref, order);
    return {
      ref, status: "created", amountPaise, currency, issuerCountry: "IN",
      // simulated hosted-checkout URL; the donor "pays" here in sandbox land
      checkoutUrl: `/donate/checkout?ref=${ref}`,
    };
  },
  fetchOrder(ref) {
    const o = sandboxOrders.get(ref);
    if (!o) return null;
    return { ref, status: o.status, amountPaise: o.amountPaise, currency: o.currency, issuerCountry: o.issuerCountry };
  },
  refund(ref, amountPaise) {
    const o = sandboxOrders.get(ref);
    if (!o || o.status !== "paid") return { ok: false, gatewayRef: "" };
    o.status = "refunded";
    return { ok: true, gatewayRef: `sbrf_${randomUUID().slice(0, 12)}` };
  },
};

/** Sandbox-only: simulate the donor completing payment on the hosted checkout. */
export function sandboxSimulatePayment(ref: string): { ok: boolean; order?: GatewayOrderStatus } {
  if (configuredGatewayDriver() !== "sandbox") return { ok: false };
  const o = sandboxOrders.get(ref);
  if (!o) return { ok: false };
  o.status = "paid";
  return { ok: true, order: sandboxGateway.fetchOrder(ref) ?? undefined };
}

/** Sandbox-only: seed a foreign-issuer order to exercise the pre-FCRA rejection path. */
export function sandboxMarkForeignIssuer(ref: string): void {
  const o = sandboxOrders.get(ref);
  if (o) o.issuerCountry = "US";
}

/** Sandbox-only test hook: rewrites a sandbox order's amount to exercise the
 *  amount-mismatch dead-letter path (webhook must re-fetch and refuse). */
export function sandboxMutateAmount(ref: string, amountPaise: number): void {
  const o = sandboxOrders.get(ref);
  if (o) o.amountPaise = amountPaise;
}

function configuredGatewayDriver(): string {
  return (process.env.PAYMENT_GATEWAY ?? "sandbox").trim().toLowerCase();
}

/** Resolve the configured gateway (env-driven; sandbox by default). */
export function paymentGateway(): PaymentGateway {
  switch (configuredGatewayDriver()) {
    case "sandbox": return sandboxGateway;
    case "razorpay": throw new Error("PAYMENT_GATEWAY=razorpay driver not attached yet — attach at this seam (docs/12 §4)");
    default: throw new Error(`unknown PAYMENT_GATEWAY driver: ${configuredGatewayDriver()}`);
  }
}

/* ── Webhook signature (docs/15 §3: verify → dedupe → re-fetch → match) ── */

const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET ?? "maiterya-sandbox-webhook-secret";

/** Sign a raw webhook body (sandbox driver + tests use this). */
export function signWebhook(rawBody: string): string {
  return createHmac("sha256", WEBHOOK_SECRET).update(rawBody, "utf8").digest("hex");
}

/** Constant-time HMAC verification of a webhook signature header value. */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = Buffer.from(signWebhook(rawBody), "utf8");
  const provided = Buffer.from(signature.trim().toLowerCase(), "utf8");
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

/** The canonical webhook payload the sandbox gateway emits. */
export interface GatewayWebhookPayload {
  eventId: string;          // gateway's own id — the dedupe key
  orderRef: string;
  eventType: "payment.captured" | "payment.failed" | "refund.processed";
  amountPaise?: number;     // advisory only; the re-fetch is authoritative
  currency?: string;
}

/** Sandbox driver: emit the signed webhook body exactly as a gateway would. */
export function sandboxEmitWebhook(payload: GatewayWebhookPayload): { rawBody: string; signature: string } {
  const rawBody = JSON.stringify(payload);
  return { rawBody, signature: signWebhook(rawBody) };
}
