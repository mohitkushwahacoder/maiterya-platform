# 11 — Database Schema and Entity Relationships

**Project:** MAITERYA Web Platform
**Document status:** Draft for review — v1.0
**Date:** 2026-12-26
**Related:** `10-system-architecture.md` (ADR-003, ADR-006), `12-api-integration-spec.md`

---

## 1. Conventions

- UUID primary keys (`gen_random_uuid()`); public slugs separate; sequential IDs never exposed.
- All timestamps `timestamptz` stored UTC; `created_by`/`updated_by` FKs on governed tables.
- Soft deletion only where a hard delete would break audit chains; personal data removal via `deleted_at` + scrub job (see retention `13` §7).
- Every lifecycle-bearing table records state transitions to `audit_log` (via triggers or application emissions — application-emitted in this codebase).
- Safeguarding entities live in schema `sg` with separate credentials; the public/main schema references only opaque IDs/booleans from it.
- Naming: snake_case tables; `*_status` enums implemented as Postgres enums or check constraints (enums preferred for reviewability).

## 2. Entity catalogue by domain

### Identity

```sql
users(id, email UNIQUE, email_verified_at, password_hash NULL, phone,
      full_name, preferred_language, status, mfa_secret_enc, mfa_recovery_hashes,
      created_at, updated_at, last_login_at, deleted_at)
roles(id, key UNIQUE, description, is_privileged)
user_roles(id, user_id, role_id, scope_type NULL, scope_ref NULL,
           granted_by, granted_at, reason, expires_at)      -- audit-logged
sessions(id, user_id, token_hash, created_at, last_seen_at,
         expires_at, revoked_at, ip, user_agent)
```

### Geography

```sql
states(id, code, name_en, name_hi)
districts(id, state_id FK, code, name_en, name_hi)
localities(id, district_id FK, name, coordinates NULL)   -- coords consent-gated
```

### Programmes & projects

```sql
programmes(id, mission_area enum(climate, child_rights), name_en, name_hi,
            slug, description, status, owner_id FK users)
projects(id, code UNIQUE (e.g. CLM-2027-014), programme_id FK,
         title, slug, mission_area, state_id FK, district_id FK, locality_id FK NULL,
         owner_id, start_date, planned_end_date, actual_end_date NULL,
         status enum(draft,in_review,approved,published,active,paused,completed,archived),
         description, objectives jsonb, is_child_facing boolean,
         budget_visibility enum(internal,public_summary,hidden),
         created_at, updated_at)
project_members(id, project_id, user_id, role_in_project, added_by, added_at)
milestones(id, project_id, name, due_date, status, completed_at, notes)
```

### Campaigns & events

```sql
campaigns(id, title, slug, mission_area, status enum(draft,...,archived),
          goal, starts_on, ends_on, state_id NULL, district_id NULL,
          audience, fundraising_purpose_id FK NULL, created_by)
campaign_projects(campaign_id, project_id)              -- M:N
events(id, title, slug, event_type enum(drive,workshop,session,meeting,online),
       project_id FK NULL, campaign_id FK NULL,
       starts_at, ends_at, venue, online_link, capacity NULL,
       registration_opens_at, registration_closes_at,
       is_child_facing boolean, eligibility_text, status, created_by)
event_registrations(id, event_id, user_id, registered_at, status
       enum(confirmed,cancelled,attended,absent,no_show), marked_by NULL)
attendance_records(id, event_id, user_id, marked_by, marked_at,
       source enum(manual,correction), note NULL)       -- corrections append-only
```

### Volunteers

```sql
volunteer_applications(id, name, email, phone, state_id, district_id, city,
       interests jsonb, skills, availability, preferred_mode,
       source, consent_version, coc_accepted_version, submitted_at,
       status enum(submitted,under_review,info_requested,approved,declined),
       reviewer_id NULL, review_note NULL, decided_at NULL)
volunteer_profiles(id, user_id UNIQUE FK, status enum(approved,inactive,suspended),
       interests, skills, verification_status, city, state_id, district_id)
volunteer_assignments(id, volunteer_user_id, project_id NULL, event_id NULL,
       assigned_by, assigned_at, released_at NULL, role_text)
volunteer_training(id, user_id, training_type, training_version,
       completed_on, recorded_by)                        -- in sg schema? no: main, but
                                                          -- authorisation flag in sg
```

> The **child-facing authorisation flag** lives in the safeguarding schema (`sg.child_facing_authorisations`), exposing only `(user_id, is_authorised, last_reviewed_on)` via a controlled view — per ADR-006.

### Field operations

```sql
field_reports(id, project_id FK, activity_type enum(education_session,plantation,
       cleanup,survey,community_meeting,other), state_id, district_id, locality_id NULL,
       activity_date, attendance_male, attendance_female, attendance_adults,
       attendance_children, narrative, submitted_by, status
       enum(draft,submitted,returned,approved,rejected), submitted_at, reviewed_by NULL,
       review_comment NULL, reviewed_at NULL)
field_report_evidence(id, field_report_id, media_asset_id FK, caption)
environmental_concerns(id, ticket_no UNIQUE, category enum(waste,plastic,water_pollution,
       tree_cutting,other), description, state_id, district_id, locality_text,
       observed_on, media_asset_id NULL, contact_email NULL, contact_phone NULL,
       consent_version, status enum(submitted,under_review,needs_info,assigned,
       action_recorded,closed), assigned_to NULL, resolution_summary NULL,
       submitted_at, closed_at NULL)
```

### Content & media

```sql
content_items(id, type enum(article,page,resource,help_entry), slug,
       category_id FK NULL, is_safety_critical boolean,
       status enum(draft,in_review,approved,scheduled,published,archived,returned),
       publish_at NULL, published_at NULL, archived_at NULL,
       seo_title, seo_description, canonical_slug)
content_translations(id, content_id FK, locale enum(en,hi), title, body,
       translation_status enum(source,requested,in_progress,reviewed,published),
       reviewer_id NULL, machine_assisted boolean, updated_by, updated_at)
categories(id, key, name_en, name_hi, mission_area NULL)
media_assets(id, storage_key, mime, size_bytes, checksum, uploaded_by,
       width NULL, height NULL, depicts_identifiable_minor boolean DEFAULT false,
       consent_record_id FK NULL,                   -- required if depicts=true
       exif_stripped boolean, scan_status enum(pending,clean,flagged))
consent_records(id, subject_type enum(guardian,self), subject_ref, obtained_by,
       obtained_on, scope enum(web,gallery,report), expires_on NULL, document_key)
content_media(content_id, media_asset_id, role enum(hero,body,gallery))
```

### Impact

```sql
indicators(id, key UNIQUE, mission_area, name_en, name_hi,
       indicator_type enum(output,outcome), unit, definition,
       reporting_frequency enum(event,monthly,quarterly,annual),
       dedup_policy NULL, current_version, created_by)
indicator_versions(id, indicator_id, version, definition, unit, effective_from)
observations(id, indicator_id, indicator_version_id FK, period_start, period_end,
       value NUMERIC, source_type enum(field_report,event,manual,survey),
       source_ref_table, source_ref_id, submitted_by, submitted_at,
       status enum(draft,submitted,verified,rejected,corrected),
       verified_by NULL, verified_at NULL, supersedes_id NULL, correction_reason NULL,
       evidence_media_ids jsonb)
public_impact_aggregates(indicator_id, period_start, period_end, value,
       computed_at, includes_correction boolean)      -- materialised nightly
```

### Institutions & enquiries

```sql
institutions(id, name, institution_type enum(school,college,ngo,corporate,government),
       state_id, district_id, contact_name, contact_email, contact_phone,
       status, created_by)
institution_programmes(institution_id, project_id, linkage_note, linked_by)
enquiries(id, enquiry_type enum(school,institution,csr,media,general,donation),
       from_name, from_email, from_phone NULL, organisation NULL,
       state_id NULL, message, consent_version, submitted_at,
       status enum(new,in_progress,responded,closed), assigned_to NULL,
       sla_due_at, closed_at NULL)
```

### Finance (schema `fin`, gate-gated tables exist from R4 but stay dormant)

```sql
payment_orders(id, idempotency_key UNIQUE, donor_user_id NULL,
       purpose enum(general,project_earmarked), project_id NULL,
       amount_minor, currency DEFAULT 'INR', gateway, gateway_order_ref,
       status enum(created,awaiting_payment,paid,failed,refunded),
       created_at, paid_at NULL, failure_reason NULL)
gateway_transactions(id, payment_order_id, gateway_event_id UNIQUE,
       signature_verified boolean, event_payload jsonb, processed_at,
       status enum(received,processed,replayed_duplicate,rejected))
donations(id, payment_order_id UNIQUE, donor_user_id NULL,
       donor_name, donor_email, donor_address NULL,   -- income-tax receipt fields
       amount_minor, purpose, project_id NULL,
       receipt_id NULL, donated_at, is_foreign_source boolean DEFAULT false)
receipts(id, donation_id UNIQUE, receipt_no UNIQUE gap-free, issued_at,
       wording_version, pdf_storage_key)
refunds(id, donation_id, amount_minor, reason, refunded_at, processed_by)
expenses(id, project_id, voucher_no, amount_minor, expense_date,
       category, description, evidence_media_id, entered_by)
donation_gate_metadata(id, enabled_by, enabled_at, registrations jsonb,
       gateway_account_ref, legal_review_ref)         -- ADR-005
```

### Notifications & jobs

```sql
notification_preferences(user_id, channel, category, enabled)
notifications(id, user_id, type, payload jsonb, read_at NULL, created_at)
email_outbox(id, to_email, template, vars jsonb, status enum(queued,sent,failed,
       dead), attempts, last_error, sent_at)
jobs(id, type, payload jsonb, run_at, status enum(queued,running,done,failed,dead),
     attempts, locked_at, result jsonb)
```

### Audit (append-only)

```sql
audit_log(id BIGSERIAL, at, actor_user_id NULL, action, target_type,
          target_id, before jsonb NULL, after jsonb NULL, reason NULL,
          request_id, prev_hash NULL, row_hash)      -- hash-chained nightly
access_reviews(id, period, reviewer, findings, actions, completed_at)
```

### Safeguarding schema `sg` (separate credentials)

```sql
sg.training_records(id, user_id, training_type, version, completed_on,
       recorded_by, evidence_key)
sg.child_facing_authorisations(id, user_id, is_authorised, authorised_by,
       authorised_on, review_due_on, suspended_on NULL, suspension_reason NULL)
sg.referral_records(id, date_category, action_taken, statutory_reference,
       officer, created_at, closed_at NULL)  -- minimal fields only; no free-text
                                              -- case detail beyond category enums
sg.access_log(id, at, user_id, action, record_ref)  -- every SG read/write logged
```

## 3. Entity-relationship overview

```mermaid
erDiagram
    users ||--o{ user_roles : holds
    roles ||--o{ user_roles : grants
    users ||--o{ sessions : has
    users ||--o{ volunteer_profiles : is
    volunteer_profiles ||--o{ volunteer_assignments : receives
    projects }o--|| programmes : belongs-to
    projects ||--o{ project_members : has
    projects ||--o{ milestones : has
    projects ||--o{ field_reports : generates
    campaigns ||--o{ campaign_projects : links
    projects ||--o{ campaign_projects : linked-by
    events }o--|| projects : "under (optional)"
    events }o--|| campaigns : "under (optional)"
    events ||--o{ event_registrations : receives
    users ||--o{ event_registrations : registers
    field_reports ||--o{ field_report_evidence : has
    media_assets ||--o{ field_report_evidence : referenced-in
    field_reports ||--o{ observations : "feeds (approved only)"
    indicators ||--o{ indicator_versions : versions
    indicators ||--o{ observations : measured-by
    content_items ||--o{ content_translations : "EN/HI pair"
    content_items ||--o{ content_media : embeds
    media_assets }o--o| consent_records : "required if child-identifiable"
    payment_orders ||--|| donations : "on success, 1:1"
    donations ||--|| receipts : "receipt 1:1"
    institutions ||--o{ institution_programmes : partners-in
    projects ||--o{ institution_programmes : partnered-by
    volunteer_applications }o--|| users : "creates on approval"
```

## 4. Status machine summary (single source for statuses)

| Entity | Allowed transitions |
|---|---|
| project | draft→in_review→approved→published→active→paused→active / active→completed→archived |
| campaign | draft→in_review→approved→published→active→completed→archived |
| event | draft→published→registration_open→ongoing→completed→archived (+cancelled) |
| content | draft→in_review→approved→scheduled→published→archived; in_review→returned→draft |
| field_report | draft→submitted→(approved \| returned→draft) |
| observation | draft→submitted→(verified \| rejected); verified→corrected(new row) |
| volunteer_application | submitted→under_review→(approved \| info_requested→submitted \| declined) |
| environmental_concern | submitted→under_review→(needs_info | assigned)→action_recorded→closed |
| payment_order | created→awaiting_payment→(paid | failed); paid→refunded |

These mirror `06`/`07` and are the enum values in code — the DB and UI never diverge.

## 5. Data-integrity rules

1. **Publication invariants:** row-level policies / query guards ensure `status ∈ {published, active, completed}` for public reads of projects/campaigns/events/content.
2. **Aggregate-only beneficiary data:** field_reports carry counts; a CHECK constraint enforces narrative cannot contain beneficiary-name columns (no such column exists to misuse).
3. **Consent gate:** `media_assets.depicts_identifiable_minor = true` → `consent_record_id NOT NULL` enforced by constraint + application check before public attachment.
4. **Receipt sequence gap-free:** `receipts.receipt_no` allocated inside the issuing transaction; gaps only via documented cancellation entries.
5. **Observation correctness:** verified observations immutable; corrections insert superseding rows with `supersedes_id` chain.
6. **No sequential IDs in URLs:** slugs/tickets only; enforced by route validation.
7. **Foreign-source flag:** `payment_orders` created with non-INR/foreign-donor signals rejected pre-gate by application check + daily audit query.

## 6. Retention map (summary; full policy in 13 §7)

| Data class | Retention |
|---|---|
| Volunteer applications (declined) | 24 months then anonymised |
| Volunteer profiles (active) | life of engagement + 36 months |
| Donor/finance records | statutory finance retention (8 years class, confirm with auditor) |
| Environmental concerns | 36 months after closure |
| Field reports & evidence | 7 years (programme audit) |
| Safeguarding records | per written SG policy; shortest lawful period; officer-controlled |
| Sessions/audit | sessions 90 days; audit 7 years (append-only) |
| Media consent records | life of asset + 1 year |

## 7. Migration and seed strategy

- Versioned migrations, reviewed in PRs; expand-then-contract for zero-downtime.
- Seed: states/districts reference data, role definitions, indicator catalogue (initial set from `06` §8.1, marked "confirm with programmes"), statuses, admin bootstrap script (first super_admin via CLI with MFA enrollment).
- Environments never share databases; staging seeds are synthetic (no real PII, no real safeguarding data — ever).
