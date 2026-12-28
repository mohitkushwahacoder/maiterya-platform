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
  started_on TEXT NOT NULL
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
`;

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
