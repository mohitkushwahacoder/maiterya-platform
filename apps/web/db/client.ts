import Database from "better-sqlite3";
import type BetterSqlite3 from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { seedIfEmpty } from "./seed";

/* ── SQLite persistence, interim platform store (ADR-003 amendment).
   One better-sqlite3 connection per process (WAL, FK on), file at
   MAITERYA_DB_FILE (default data/maiterya.db, ":memory:" for tests).
   The Postgres schema in db/schema.ts remains the production target;
   repo-pg.ts will attach at the same seams when DATABASE_URL is set. ── */

const globalForDb = globalThis as unknown as { __maiteryaSqlite?: Database.Database };

const DDL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  roles TEXT NOT NULL,
  scopes TEXT NOT NULL,
  preferred_language TEXT NOT NULL,
  status TEXT NOT NULL,
  mfa INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT,
  totp_secret TEXT,
  created_at TEXT NOT NULL,
  last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  at TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS field_reports (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  state_id TEXT NOT NULL,
  district_id TEXT NOT NULL,
  activity_date TEXT NOT NULL,
  attendance_adults INTEGER NOT NULL,
  attendance_children INTEGER NOT NULL,
  volunteer_hours REAL NOT NULL,
  narrative TEXT NOT NULL,
  submitter_id TEXT NOT NULL,
  submitter_name TEXT NOT NULL,
  status TEXT NOT NULL,
  reviewer_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS indicators (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  unit TEXT NOT NULL,
  indicator_type TEXT NOT NULL,
  version INTEGER NOT NULL,
  definition TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observations (
  id TEXT PRIMARY KEY,
  indicator_id TEXT NOT NULL,
  period TEXT NOT NULL,
  value INTEGER NOT NULL,
  source_ref TEXT NOT NULL,
  submitter_id TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL,
  verifier_id TEXT,
  verified_at TEXT
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_hi TEXT,
  excerpt TEXT NOT NULL,
  excerpt_hi TEXT,
  category TEXT NOT NULL,
  mission_area TEXT NOT NULL,
  safety_critical INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  body_hi TEXT,
  status TEXT NOT NULL,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  reviewer_id TEXT,
  reviewer_name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS volunteer_applications (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  state_id TEXT NOT NULL,
  district_id TEXT,
  city TEXT,
  interests TEXT NOT NULL,
  availability TEXT NOT NULL,
  preferred_mode TEXT NOT NULL,
  skills TEXT,
  source TEXT,
  consent_version TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL,
  review_note TEXT,
  decided_at TEXT
);

CREATE TABLE IF NOT EXISTS environmental_concerns (
  id TEXT PRIMARY KEY,
  ticket_no TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  state_id TEXT NOT NULL,
  district_id TEXT,
  locality TEXT,
  observed_on TEXT NOT NULL,
  contact_email TEXT,
  status TEXT NOT NULL,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  enquiry_type TEXT NOT NULL,
  from_name TEXT NOT NULL,
  from_email TEXT NOT NULL,
  from_phone TEXT,
  organisation TEXT,
  state_id TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_registrations (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_slug TEXT NOT NULL,
  user_id TEXT NOT NULL,
  registered_at TEXT NOT NULL,
  UNIQUE (event_id, user_id)
);

CREATE TABLE IF NOT EXISTS public_projects (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  title_hi TEXT NOT NULL,
  mission_area TEXT NOT NULL,
  state_name TEXT NOT NULL,
  district_name TEXT,
  status TEXT NOT NULL,
  summary TEXT NOT NULL,
  summary_hi TEXT NOT NULL,
  started_on TEXT NOT NULL,
  earmarkable INTEGER NOT NULL DEFAULT 0  -- donation earmarking (docs/15 §1)
);

CREATE TABLE IF NOT EXISTS public_events (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  title_hi TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  venue TEXT NOT NULL,
  event_type TEXT NOT NULL,
  capacity INTEGER,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public_campaigns (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  title_hi TEXT NOT NULL,
  mission_area TEXT NOT NULL,
  summary TEXT NOT NULL,
  summary_hi TEXT NOT NULL,
  state_name TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  ends_on TEXT,
  status TEXT NOT NULL,
  done INTEGER NOT NULL,
  target INTEGER NOT NULL,
  unit TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public_programmes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  mission_area TEXT NOT NULL,
  summary TEXT NOT NULL,
  project_count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS public_impact_metrics (
  key TEXT PRIMARY KEY,
  mission_area TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  unit TEXT NOT NULL,
  value INTEGER NOT NULL,
  period_label TEXT NOT NULL,
  indicator_type TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS knowledge_articles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  title_hi TEXT,
  excerpt TEXT NOT NULL,
  excerpt_hi TEXT,
  category TEXT NOT NULL,
  mission_area TEXT NOT NULL,
  locale_available TEXT NOT NULL,
  published_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS help_contacts (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  number TEXT NOT NULL,
  when_en TEXT NOT NULL,
  when_hi TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,           -- public certificate id (MAI-YYYY-NNNNNN)
  seq INTEGER NOT NULL UNIQUE,   -- sequential numbering (docs/06 §5.5)
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  project_id TEXT NOT NULL,
  project_title TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  activity_date TEXT NOT NULL,
  hours REAL NOT NULL,           -- attendance-derived volunteer hours
  issued_at TEXT NOT NULL,
  issued_by TEXT NOT NULL,
  issued_by_name TEXT NOT NULL,
  revoked_at TEXT,
  revoked_reason TEXT,
  field_report_id TEXT NOT NULL,
  UNIQUE (field_report_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates (user_id);

-- evidence uploads (docs/06 §6.2): private storage, reviewers only, never
-- public; child-faces consent flag blocks reuse. BLOBs live in SQLite for the
-- interim store (ADR-003); production moves them to object storage.
CREATE TABLE IF NOT EXISTS evidence_files (
  id TEXT PRIMARY KEY,
  field_report_id TEXT NOT NULL,
  filename TEXT NOT NULL,          -- original name, display only
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,           -- bytes, capped at upload time
  depicts_children INTEGER NOT NULL DEFAULT 0, -- consent-tag rule (§3.5/§6.2)
  consent_recorded INTEGER NOT NULL DEFAULT 0,
  uploaded_by TEXT NOT NULL,
  uploaded_by_name TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  data BLOB NOT NULL               -- private; served only to reviewers
);
CREATE INDEX IF NOT EXISTS idx_evidence_report ON evidence_files (field_report_id);

-- translation workflow (docs/06 §3.4): request -> translate -> review for
-- article HI counterparts. Machine-assisted drafts are flagged and never
-- publish safety-critical content without human review.
CREATE TABLE IF NOT EXISTS translation_requests (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  requested_by_name TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  status TEXT NOT NULL,            -- requested | in_progress | reviewed | published
  machine_assisted INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  reviewer_id TEXT,
  reviewer_name TEXT
);
CREATE INDEX IF NOT EXISTS idx_translation_article ON translation_requests (article_id);

CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_field_reports_updated ON field_reports (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_observations_status ON observations (status);
CREATE INDEX IF NOT EXISTS idx_articles_status ON articles (status);
CREATE INDEX IF NOT EXISTS idx_applications_status ON volunteer_applications (status);
CREATE INDEX IF NOT EXISTS idx_public_events_starts ON public_events (starts_at);

-- finance module (docs/15): built dormant in R4 behind donations_enabled;
-- the gate holds stored L-1 metadata (ADR-005). Money is integer paise, INR
-- only — foreign contributions are rejected until L-4/FCRA clears.
CREATE TABLE IF NOT EXISTS feature_flags (
  key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  gate_metadata TEXT,
  updated_by TEXT,
  updated_by_name TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  user_id TEXT,                      -- donor account when logged in; NULL for guest
  purpose TEXT NOT NULL,             -- 'general' | 'project'
  project_id TEXT,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL,             -- 'INR' only at creation
  status TEXT NOT NULL,              -- created | awaiting_payment | paid | failed | cancelled
  gateway TEXT NOT NULL,             -- 'sandbox' (driver name in production)
  gateway_order_ref TEXT,
  donor_name TEXT NOT NULL,
  donor_email TEXT NOT NULL,
  donor_pan TEXT,
  is_foreign_source INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders (status);
CREATE INDEX IF NOT EXISTS idx_payment_orders_ref ON payment_orders (gateway_order_ref);

CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  payment_order_id TEXT NOT NULL UNIQUE,  -- 1:1 with a verified paid order (docs/15 §3)
  receipt_id TEXT UNIQUE,
  donor_user_id TEXT,
  donor_name TEXT NOT NULL,          -- PII: finance class only (docs/15 §9)
  donor_email TEXT NOT NULL,
  donor_pan TEXT,
  donor_address TEXT,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL,
  purpose TEXT NOT NULL,
  project_id TEXT,
  is_foreign_source INTEGER NOT NULL DEFAULT 0,
  is_80g_eligible INTEGER NOT NULL DEFAULT 0,
  received_at TEXT NOT NULL,
  status TEXT NOT NULL               -- active | refunded
);
CREATE INDEX IF NOT EXISTS idx_donations_status ON donations (status);

CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,               -- MAI-RCPT-YYYY-NNNNNN, gap-free (docs/15 §9)
  seq INTEGER NOT NULL UNIQUE,
  donation_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  wording_80g TEXT,                  -- 80G sentence from gate metadata; NULL while L-3 unverified
  issued_at TEXT NOT NULL,
  issued_by TEXT NOT NULL,
  issued_by_name TEXT NOT NULL,
  voided_at TEXT,
  void_reason TEXT,
  superseded_by TEXT
);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  donation_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL,              -- recorded | executed | dead_letter
  recorded_by TEXT NOT NULL,
  recorded_by_name TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  second_approver_id TEXT,           -- dual control above threshold (docs/15 §5)
  second_approved_at TEXT,
  executed_at TEXT,
  gateway_ref TEXT
);
CREATE INDEX IF NOT EXISTS idx_refunds_status ON refunds (status);

CREATE TABLE IF NOT EXISTS gateway_events (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,     -- gateway's own id: the dedupe key (docs/15 §3)
  gateway_order_ref TEXT NOT NULL,
  event_type TEXT NOT NULL,
  amount_paise INTEGER,
  currency TEXT,
  signature_valid INTEGER NOT NULL,
  outcome TEXT NOT NULL,             -- applied | duplicate | amount_mismatch | unknown_order | bad_signature | dead_letter
  received_at TEXT NOT NULL,
  processed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_gateway_events_ref ON gateway_events (gateway_order_ref);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  category TEXT NOT NULL,            -- programme | fees | other
  amount_paise INTEGER NOT NULL,
  voucher_ref TEXT NOT NULL,
  incurred_on TEXT NOT NULL,
  note TEXT,
  recorded_by TEXT NOT NULL,
  recorded_by_name TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_project ON expenses (project_id);

-- media object index (R4): storage driver seam. Driver 'sqlite' keeps BLOBs
-- in evidence_files (ADR-003 interim); driver 'fs' stores content-addressed
-- files under MAITERYA_MEDIA_DIR and records the reference here — the seam
-- production S3-compatible object storage attaches at.
CREATE TABLE IF NOT EXISTS media_objects (
  id TEXT PRIMARY KEY,               -- evidence file id
  driver TEXT NOT NULL,              -- sqlite | fs
  key TEXT NOT NULL,                 -- sha256 content address (fs driver)
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- institutions & partnerships (docs/06 §9 P1, docs/11 §institutions):
-- partner registry with geography, programme linkages and an engagement
-- log. CSR-facing utilisation reports are generated from the SAME finance
-- aggregates (docs/15 §7) — never a separate spreadsheet path.
CREATE TABLE IF NOT EXISTS institutions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  institution_type TEXT NOT NULL,     -- school | college | ngo | corporate | government
  state_id TEXT NOT NULL,
  district_id TEXT,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  status TEXT NOT NULL,               -- active | inactive | archived
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_institutions_type ON institutions (institution_type);
CREATE INDEX IF NOT EXISTS idx_institutions_status ON institutions (status);

CREATE TABLE IF NOT EXISTS institution_links (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  linkage_note TEXT,
  linked_by TEXT NOT NULL,
  linked_by_name TEXT NOT NULL,
  linked_at TEXT NOT NULL,
  UNIQUE (institution_id, project_id)
);
CREATE INDEX IF NOT EXISTS idx_institution_links_inst ON institution_links (institution_id);

CREATE TABLE IF NOT EXISTS institution_notes (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL,
  note TEXT NOT NULL,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_institution_notes_inst ON institution_notes (institution_id);

CREATE TABLE IF NOT EXISTS beneficiaries (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  gender TEXT NOT NULL,
  age_band TEXT NOT NULL,
  state_id TEXT NOT NULL,
  district_id TEXT,
  locality TEXT,
  program_id TEXT,
  enrolled_on TEXT NOT NULL,
  status TEXT NOT NULL,
  support_note TEXT,
  consent_on_file INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_beneficiaries_scope ON beneficiaries (state_id, district_id);
CREATE INDEX IF NOT EXISTS idx_beneficiaries_program ON beneficiaries (program_id);
`;

/* Idempotent column/data migrations for pre-existing database files:
   run after DDL, ignore "duplicate column" errors. */
const MIGRATIONS = [
  // password reset tokens (FR-AUTH-004): hashed at rest, single-use, expiring
  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at TEXT NOT NULL
  )`,
  // programme_manager demo login (docs/05 §13: the only class besides super_admin
  // that can publish programs — needed for the workspace module workflows)
  `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
   SELECT 'u-pm', 'pm@maiterya.example', 'programme.manager', '["programme_manager"]', '[{"type":"global"}]', 'en', 'active', 0, NULL, NULL, '2026-10-01T09:00:00.000Z', NULL
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'pm@maiterya.example')`,
  "ALTER TABLE public_projects ADD COLUMN earmarkable INTEGER NOT NULL DEFAULT 0",
  "UPDATE public_projects SET earmarkable = 1 WHERE id = 'p1'", // Green Schools earmarkable (finance setup)
  // finance_manager demo login (docs/15 §10: finance class + MFA) for pre-existing DBs
  `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
   SELECT 'u-finance', 'finance@maiterya.example', 'finance', '["finance_manager"]', '[{"type":"global"}]', 'en', 'active', 1, NULL, NULL, '2026-10-01T09:00:00.000Z', NULL
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'finance@maiterya.example')`,
  // R5 coordinator demo logins with geographic scopes (state / district)
  `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
   SELECT 'u-raj-coord', 'raj.coordinator@maiterya.example', 'raj.coordinator', '["state_coordinator"]', '[{"type":"state","ref":"raj"}]', 'en', 'active', 0, NULL, NULL, '2026-10-01T09:00:00.000Z', NULL
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'raj.coordinator@maiterya.example')`,
  `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
   SELECT 'u-jaipur-coord', 'jaipur.coordinator@maiterya.example', 'jaipur.coordinator', '["district_coordinator"]', '[{"type":"district","ref":"raj-jaipur"}]', 'en', 'active', 0, NULL, NULL, '2026-10-01T09:00:00.000Z', NULL
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'jaipur.coordinator@maiterya.example')`,
  // R5 demo queue rows across states so scope filtering is observable (sentinel-guarded)
  `INSERT INTO field_reports (id, project_id, activity_type, state_id, district_id, activity_date,
     attendance_adults, attendance_children, volunteer_hours, narrative, submitter_id, submitter_name, status, reviewer_note, created_at, updated_at)
   SELECT 'fr-demo-1', 'p1', 'plantation', 'raj', 'raj-jaipur', '2026-12-18', 14, 8, 18,
     'Plantation at Mansarovar Central Park with the resident welfare association; saplings adopted by households.',
     'u-raj-coord', 'State Coordinator', 'submitted', NULL, '2026-12-20T09:00:00.000Z', '2026-12-20T09:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM field_reports WHERE id = 'fr-demo-1')`,
  `INSERT INTO field_reports (id, project_id, activity_type, state_id, district_id, activity_date,
     attendance_adults, attendance_children, volunteer_hours, narrative, submitter_id, submitter_name, status, reviewer_note, created_at, updated_at)
   SELECT 'fr-demo-2', 'p2', 'cleanup', 'del', 'del-east', '2026-12-19', 22, 0, 26,
     'Yamuna bank clean-up near ITO stretch; waste segregated and handed to authorised recyclers.',
     'u-rev', 'Programme Manager', 'submitted', NULL, '2026-12-20T09:00:00.000Z', '2026-12-20T09:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM field_reports WHERE id = 'fr-demo-2')`,
  `INSERT INTO field_reports (id, project_id, activity_type, state_id, district_id, activity_date,
     attendance_adults, attendance_children, volunteer_hours, narrative, submitter_id, submitter_name, status, reviewer_note, created_at, updated_at)
   SELECT 'fr-demo-3', 'p3', 'education_session', 'raj', 'raj-ajmer', '2026-12-21', 6, 31, 12,
     'RTE awareness session for parents and teachers at the District Institute of Education, Ajmer.',
     'u-raj-coord', 'State Coordinator', 'submitted', NULL, '2026-12-20T09:00:00.000Z', '2026-12-20T09:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM field_reports WHERE id = 'fr-demo-3')`,
  `INSERT INTO volunteer_applications (id, name, email, phone, state_id, district_id, city, interests,
     availability, preferred_mode, skills, source, consent_version, submitted_at, status, review_note, decided_at)
   SELECT 'va-demo-1', 'Meera Sharma', 'meera.sharma@example.org', NULL, 'raj', 'raj-jaipur', 'Jaipur',
     '["plantation","climate"]', 'weekends', 'field', NULL, NULL, 'v1', '2026-12-18T05:00:00.000Z', 'submitted', NULL, NULL
   WHERE NOT EXISTS (SELECT 1 FROM volunteer_applications WHERE id = 'va-demo-1')`,
  `INSERT INTO volunteer_applications (id, name, email, phone, state_id, district_id, city, interests,
     availability, preferred_mode, skills, source, consent_version, submitted_at, status, review_note, decided_at)
   SELECT 'va-demo-2', 'Arjun Verma', 'arjun.verma@example.org', NULL, 'del', 'del-new', 'New Delhi',
     '["cleanup"]', 'weekends', 'both', NULL, NULL, 'v1', '2026-12-19T05:00:00.000Z', 'submitted', NULL, NULL
   WHERE NOT EXISTS (SELECT 1 FROM volunteer_applications WHERE id = 'va-demo-2')`,
  `INSERT INTO volunteer_applications (id, name, email, phone, state_id, district_id, city, interests,
     availability, preferred_mode, skills, source, consent_version, submitted_at, status, review_note, decided_at)
   SELECT 'va-demo-3', 'Sneha Rao', 'sneha.rao@example.org', NULL, 'kar', 'kar-bengaluru', 'Bengaluru',
     '["education","child_rights"]', 'evenings', 'online', NULL, NULL, 'v1', '2026-12-20T05:00:00.000Z', 'submitted', NULL, NULL
   WHERE NOT EXISTS (SELECT 1 FROM volunteer_applications WHERE id = 'va-demo-3')`,
  `INSERT INTO environmental_concerns (id, ticket_no, category, description, state_id, district_id,
     locality, observed_on, contact_email, status, submitted_at)
   SELECT 'ec-demo-1', 'ECD-2026-100241', 'waste', 'Mixed waste dumping behind the weekly market, near the community hall — repeating every market day.',
     'raj', 'raj-jaipur', 'Mansarovar', '2026-12-15', NULL, 'submitted', '2026-12-16T06:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM environmental_concerns WHERE id = 'ec-demo-1')`,
  `INSERT INTO environmental_concerns (id, ticket_no, category, description, state_id, district_id,
     locality, observed_on, contact_email, status, submitted_at)
   SELECT 'ec-demo-2', 'ECD-2026-100387', 'plastic', 'Single-use plastic litter along the Yamuna jogging track; burnt patch near the steps.',
     'del', 'del-east', 'ITO', '2026-12-17', NULL, 'submitted', '2026-12-18T06:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM environmental_concerns WHERE id = 'ec-demo-2')`,
  // partnership_manager demo login (docs/06 §9: institution records are the
  // partnership manager's surface; enquiries already route to this class)
  `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
   SELECT 'u-partner', 'partnerships@maiterya.example', 'partnerships', '["partnership_manager"]', '[{"type":"global"}]', 'en', 'active', 0, NULL, NULL, '2026-10-01T09:00:00.000Z', NULL
   WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'partnerships@maiterya.example')`,
  // demo institution records across types + geography, with programme links
  // and engagement notes so the console has observable history on first boot
  `INSERT INTO institutions (id, name, institution_type, state_id, district_id, contact_name, contact_email, contact_phone, status, created_by, created_by_name, created_at, updated_at)
   SELECT 'inst-1', 'Maharishi Vidya Mandir School', 'school', 'raj', 'raj-jaipur', 'Kavita Singh', 'kavita.singh@mvmjaipur.example', '0141 234 5678', 'active', 'u-partner', 'Partnership Manager', '2026-08-02T05:00:00.000Z', '2026-08-02T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institutions WHERE id = 'inst-1')`,
  `INSERT INTO institutions (id, name, institution_type, state_id, district_id, contact_name, contact_email, contact_phone, status, created_by, created_by_name, created_at, updated_at)
   SELECT 'inst-2', 'GreenEarth CSR Foundation', 'corporate', 'kar', 'kar-bengaluru', 'Ravi Deshpande', 'ravi@greenearthcsr.example', '080 4567 8900', 'active', 'u-partner', 'Partnership Manager', '2026-09-14T05:00:00.000Z', '2026-09-14T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institutions WHERE id = 'inst-2')`,
  `INSERT INTO institutions (id, name, institution_type, state_id, district_id, contact_name, contact_email, contact_phone, status, created_by, created_by_name, created_at, updated_at)
   SELECT 'inst-3', 'Ajmer District Education Office', 'government', 'raj', 'raj-ajmer', 'Mohan Lal Meena', 'deo.ajmer@rajshiksha.example', NULL, 'active', 'u-partner', 'Partnership Manager', '2026-10-08T05:00:00.000Z', '2026-10-08T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institutions WHERE id = 'inst-3')`,
  `INSERT INTO institution_links (id, institution_id, project_id, linkage_note, linked_by, linked_by_name, linked_at)
   SELECT 'il-1', 'inst-1', 'p1', 'Host school for the Green Schools programme; eco-club maintains saplings.', 'u-partner', 'Partnership Manager', '2026-08-02T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institution_links WHERE id = 'il-1')`,
  `INSERT INTO institution_links (id, institution_id, project_id, linkage_note, linked_by, linked_by_name, linked_at)
   SELECT 'il-2', 'inst-2', 'p2', 'CSR funding partner for the Yamuna clean-up drives (utilisation reporting).', 'u-partner', 'Partnership Manager', '2026-09-14T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institution_links WHERE id = 'il-2')`,
  `INSERT INTO institution_links (id, institution_id, project_id, linkage_note, linked_by, linked_by_name, linked_at)
   SELECT 'il-3', 'inst-3', 'p3', 'Facilitates teacher workshops and venue for RTE awareness sessions.', 'u-partner', 'Partnership Manager', '2026-10-08T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institution_links WHERE id = 'il-3')`,
  `INSERT INTO institution_notes (id, institution_id, note, author_id, author_name, at)
   SELECT 'in-1', 'inst-1', 'Head of school confirmed eco-club participation for the 2027 plantation cycle; consent process for photography agreed with parents.', 'u-partner', 'Partnership Manager', '2026-11-20T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institution_notes WHERE id = 'in-1')`,
  `INSERT INTO institution_notes (id, institution_id, note, author_id, author_name, at)
   SELECT 'in-2', 'inst-2', 'Quarterly utilisation report sent; CSR committee asked for survival-rate evidence — shared the verified impact dashboard period aggregate.', 'u-partner', 'Partnership Manager', '2026-12-05T05:00:00.000Z'
   WHERE NOT EXISTS (SELECT 1 FROM institution_notes WHERE id = 'in-2')`,
];

export function db(): Database.Database {
  if (globalForDb.__maiteryaSqlite) return globalForDb.__maiteryaSqlite;
  const raw = process.env.MAITERYA_DB_FILE?.trim();
  const file = raw && raw.length > 0 ? raw : "data/maiterya.db";
  if (file !== ":memory:") mkdirSync(dirname(resolve(file)), { recursive: true });
  const conn = new Database(file);
  conn.pragma("journal_mode = WAL");
  conn.pragma("foreign_keys = ON");
  conn.exec(DDL);
  seedIfEmpty(conn);
  // column/data migrations run AFTER seed so seeded rows are covered too
  for (const sql of MIGRATIONS) {
    try {
      conn.exec(sql);
    } catch {
      /* already applied */
    }
  }
  globalForDb.__maiteryaSqlite = conn;
  return conn;
}

/* Prepared-statement cache: prepare once per SQL string, reuse across calls.
   Loose Statement typing (params unknown[], rows cast at call sites) keeps the
   better-sqlite3 generics out of every consumer. */
export type LooseStatement = BetterSqlite3.Statement<unknown[], unknown>;
const stmtCache = new Map<string, LooseStatement>();

export function st(sql: string): LooseStatement {
  let stmt = stmtCache.get(sql);
  if (!stmt) {
    stmt = db().prepare(sql) as LooseStatement;
    stmtCache.set(sql, stmt);
  }
  return stmt;
}
