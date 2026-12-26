# 12 — API and Third-party Integration Specification

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `10-system-architecture.md` (ADR-002), `11-database-schema.md`, `15-donation-finance-reporting.md` (payment flows)

---

## 1. API strategy

Per ADR-002, the MVP exposes an **application-internal API surface** (HTTP route handlers in the single Next.js app) that follows the same contract discipline as a public API, so it can be lifted to a standalone service unchanged:

- Versioned under `/api/v1/...`; OpenAPI 3.1 document generated from Zod schemas (single source of truth) and kept current in CI.
- Conventions: JSON envelope; camelCase keys; cursor pagination (`?cursor=`, `?limit=` ≤ 50); RFC-style error shape; `X-Request-Id` echoed; ISO-8601 UTC timestamps (IST rendered client-side).
- Authorisation: session cookie for browser clients; the API never trusts client-supplied role claims; every protected operation calls the authorisation engine.
- Public read endpoints are cacheable (short TTL) and rate-limited; public write endpoints (forms) are aggressively rate-limited and bot-protected (honeypot + timing).

## 2. Endpoint catalogue

### 2.1 Public content & discovery (read)

```text
GET  /api/v1/content                list published items (?type=, ?category=, ?locale=)
GET  /api/v1/content/:slug          published item detail (EN/HI via ?locale)
GET  /api/v1/knowledge/search       ?q= ranked results, published-only
GET  /api/v1/programmes              list (mission filter)
GET  /api/v1/projects               list (published+ only; ?mission=, ?state=, ?district=)
GET  /api/v1/projects/:slug          detail (objectives, milestones, updates)
GET  /api/v1/campaigns, /campaigns/:slug
GET  /api/v1/events, /events/:slug   (registration state computed per-viewer)
GET  /api/v1/impact/public-summary   approved aggregates only
GET  /api/v1/impact/definitions      indicator definitions (EN/HI)
GET  /api/v1/help/contacts           verified help directory entries
```

### 2.2 Public submissions (write)

```text
POST /api/v1/volunteers/applications       (honeypot + rate limited)
POST /api/v1/concerns                      → { ticketNo }
GET  /api/v1/concerns/:ticketNo            status only, no PII
POST /api/v1/enquiries                     (?type=school|institution|csr|media|general)
POST /api/v1/newsletter/subscribe           (double opt-in)
POST /api/v1/self-reported/actions         (Take-action counter, P1, no account)
```

### 2.3 Auth & account

```text
POST /api/v1/auth/register, /auth/verify-email, /auth/login, /auth/logout
POST /api/v1/auth/password-reset-request, /auth/password-reset
POST /api/v1/auth/mfa/enroll, /auth/mfa/verify
GET  /api/v1/users/me                       profile + roles summary
PATCH /api/v1/users/me                      profile updates
GET  /api/v1/users/me/preferences, PATCH   (notifications, language)
POST /api/v1/users/me/export                (P1) personal data export request
```

### 2.4 Participation (authenticated)

```text
GET  /api/v1/users/me/applications          volunteer application status
GET  /api/v1/users/me/registrations          event/campaign registrations
POST /api/v1/events/:id/register            atomic capacity check + create
DELETE /api/v1/events/:id/registration      cancel (frees capacity)
GET  /api/v1/users/me/certificates          (P1)
GET  /api/v1/verify/:certificateId           public certificate verification
```

### 2.5 Programme operations (staff, scoped)

```text
POST /api/v1/projects            create draft
PATCH /api/v1/projects/:id       edit (status transitions via dedicated actions)
POST /api/v1/projects/:id/submit | /approve | /publish | /complete | /archive
POST /api/v1/campaigns ...       (same pattern)
POST /api/v1/events, POST /api/v1/events/:id/close
POST /api/v1/events/:id/attendance        bulk mark (authorised)
POST /api/v1/events/:id/attendance/correction   (append-only correction)
```

### 2.6 Volunteers & field reports

```text
GET  /api/v1/admin/volunteer-applications      review queue (scoped)
POST /api/v1/admin/volunteer-applications/:id/approve | /decline | /request-info
POST /api/v1/admin/volunteers/:userId/assign    (checks child-facing gate)
GET  /api/v1/field-reports                      own reports (worker)
POST /api/v1/field-reports                      create draft
PATCH /api/v1/field-reports/:id                 autosave
POST /api/v1/field-reports/:id/submit | /approve | /return
POST /api/v1/field-reports/:id/evidence         attach media (validated upload)
```

### 2.7 Impact

```text
GET/POST /api/v1/admin/indicators
POST /api/v1/admin/indicators/:id/versions
POST /api/v1/admin/observations                 submit
POST /api/v1/admin/observations/:id/verify | /reject | /correct
GET  /api/v1/admin/impact/aggregate-preview    pre-publication check
```

### 2.8 Finance (gate-gated; 503-class when disabled)

```text
POST /api/v1/donations/intent          create payment order (idempotency-key header)
GET  /api/v1/donations/:orderId/status
POST /api/v1/payments/webhook          gateway callback (signature-verified)
GET  /api/v1/users/me/donations        donor history
GET  /api/v1/users/me/donations/:id/receipt
GET  /api/v1/admin/finance/reconciliation?period=
POST /api/v1/admin/finance/refunds
```

### 2.9 Admin & platform

```text
GET/POST /api/v1/admin/users, /admin/users/:id/roles   (grant/revoke, reason)
GET  /api/v1/admin/audit?filters                      (authorised roles)
GET/POST /api/v1/admin/settings, /admin/feature-flags
GET  /api/v1/admin/enquiries, POST .../:id/assign | /close
GET  /api/v1/admin/institutions ...
```

## 3. Error and status conventions

```json
{ "error": { "code": "CAPACITY_EXCEEDED", "message": "Registrations are closed for this event.", "requestId": "req_...", "details": [] } }
```

Business status codes documented per endpoint; transport uses standard HTTP classes. Idempotency keys required on: donation intents, attendance submissions, application decisions (retry-safe).

## 4. Third-party integrations

| Integration | Provider direction | MVP/P1 | Integration notes |
|---|---|---|---|
| Transactional email | provider REST API | MVP | Templates versioned in repo; send via jobs queue; bounce/complaint webhooks → suppress list |
| Object storage | S3-compatible SDK | MVP | Private buckets; signed URL TTL ≤ 15min for private; public CDN path only for published media |
| Error monitoring | Sentry-class | MVP | PII scrubbing config; request-ID correlation |
| Payment gateway | Indian gateway (Razorpay-class) | P1 gated | Order creation server-side only; webhook signature verification; replay window; amount/currency re-check |
| Analytics | privacy-conscious (self-hosted or consent-aware SaaS) | P1 | No tracking on child-rights pages (route-class blocklist) |
| Certificate PDF | PDF lib in-process | P1 | Numbered; verification endpoint |
| DLT/SMS (future) | provider | P2+ | Only post DPDP consent review |
| UPI recurring (future) | gateway mandates | P2 | Donor-managed cancellation |

**Payment webhook contract (normative):** verify signature → dedupe on `gateway_event_id` → re-fetch order status from gateway API (never trust payload alone) → match amount+currency → transition payment order → enqueue receipt issuance → respond 2xx only after durable write. Failures retry with backoff; unmatched events land in the dead-letter admin view.

## 5. Public API (future external consumers)

Kept as a clean seam: versioned contracts, documented rate limits, API keys (issued to partners) only when R5 justifies it. **No external API exposure in MVP** beyond the site's own consumption — publishing endpoints without consumers invites support burden (challenge to the blueprint's "versioned REST + OpenAPI for future clients": contracts are disciplined now, exposure is deliberate later).

## 6. Data export formats (statutory/ops)

- Donation statement export: CSV shaped for Form 10BD/10BE fields (donor name, PAN-capable fields, amount, mode, date) — for the treasurer/auditor; **not** a legal filing generator.
- Audit export: JSONL, hash-chained segment manifest.
- Impact report export: PDF from aggregates with definitions/periods (transparency artefacts).
- Volunteer/export requests: machine-readable personal data (DPDP principal-right readiness).

## 7. Security requirements on the API surface

1. Schema validation on every input (Zod); unknown fields rejected.
2. Rate limits per route-class: auth 10/min/IP, public forms 5/min/IP, reads 60/min/IP default (headers expose limits).
3. Upload endpoints: MIME allowlist, size caps, content sniffing, scan hook, EXIF strip.
4. No PII in URL paths (slugs/tickets only); no sequential IDs anywhere.
5. CSRF-safe mutations (SameSite cookies + origin checks on state changes).
6. Webhook endpoints: signature + replay + idempotency (payments) — no cookie auth (machine route).
7. Every admin mutation → audit event (actor, target, before/after, request-id).
