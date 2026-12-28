import { randomUUID, randomInt } from "node:crypto";
import { st } from "@db/client";
import type { VolunteerApplicationInput } from "../validation/schemas";
import type { EnquiryInput } from "../validation/schemas";
import type { ConcernReportInput } from "../validation/schemas";

/* ── Repository seam (docs/10 §2): core/ never touches transport or DB drivers.
   SQLite-backed repositories run by default (ADR-003 amendment: interim platform
   store ahead of the Postgres migration). repo-pg.ts will attach at these same
   interfaces when DATABASE_URL is set. ── */

export interface VolunteerApplication {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  stateId: string;
  districtId: string | null;
  city: string | null;
  interests: string[];
  availability: string;
  preferredMode: string;
  skills: string | null;
  source: string | null;
  consentVersion: string;
  submittedAt: string;
  status: "submitted" | "under_review" | "info_requested" | "approved" | "declined";
  reviewNote: string | null;
  decidedAt: string | null;
}

export interface ConcernRecord {
  id: string;
  ticketNo: string;
  category: ConcernReportInput["category"];
  description: string;
  stateId: string;
  districtId: string | null;
  locality: string | null;
  observedOn: string;
  contactEmail: string | null;
  status: string;
  submittedAt: string;
}

export interface EnquiryRecord {
  id: string;
  enquiryType: EnquiryInput["enquiryType"];
  fromName: string;
  fromEmail: string;
  fromPhone: string | null;
  organisation: string | null;
  stateId: string | null;
  message: string;
  status: "new" | "in_progress" | "responded" | "closed";
  submittedAt: string;
}

export interface PublicProject {
  id: string;
  code: string;
  slug: string;
  title: string;
  titleHi: string;
  missionArea: "climate" | "child_rights";
  stateName: string;
  districtName: string | null;
  status: "published" | "active" | "completed";
  summary: string;
  summaryHi: string;
  startedOn: string;
}

export interface PublicEvent {
  id: string;
  slug: string;
  title: string;
  titleHi: string;
  startsAt: string;
  venue: string;
  eventType: string;
  capacity: number | null;
  status: "published" | "completed";
}

export interface PublicCampaign {
  id: string;
  code: string;
  slug: string;
  title: string;
  titleHi: string;
  missionArea: "climate" | "child_rights";
  summary: string;
  summaryHi: string;
  stateName: string;
  startsOn: string;
  endsOn: string | null;
  status: "active" | "completed";
  progress: { done: number; target: number; unit: string };
}

export interface PublicProgramme {
  id: string;
  slug: string;
  name: string;
  nameHi: string;
  missionArea: "climate" | "child_rights";
  summary: string;
  projectCount: number;
}

export interface ImpactMetric {
  key: string;
  missionArea: "climate" | "child_rights";
  nameEn: string;
  nameHi: string;
  unit: string;
  value: number;
  periodLabel: string;
  indicatorType: "output" | "outcome";
}

export interface KnowledgeArticle {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  excerpt: string;
  excerptHi: string | null;
  category: string;
  missionArea: "climate" | "child_rights";
  localeAvailable: ("en" | "hi")[];
  publishedAt: string;
}

export interface HelpContact {
  id: string;
  nameEn: string;
  nameHi: string;
  number: string;
  whenToUseEn: string;
  whenToUseHi: string;
}

export interface IVolunteerApplicationsRepo {
  create(input: VolunteerApplicationInput): Promise<VolunteerApplication>;
  listAll(): Promise<VolunteerApplication[]>;
  review(id: string, action: "approve" | "decline" | "request_info", note: string): Promise<VolunteerApplication | null>;
}

export interface IConcernsRepo {
  create(input: ConcernReportInput): Promise<ConcernRecord>;
  findByTicket(ticketNo: string): Promise<ConcernRecord | null>;
  /** Review workflow (docs/06 §6.3): submitted → under_review → needs_info | assigned → action_recorded → closed. */
  listAll(): Promise<ConcernRecord[]>;
  updateStatus(id: string, status: string, note: string): Promise<ConcernRecord | null>;
}

export interface IEnquiriesRepo {
  create(input: EnquiryInput): Promise<EnquiryRecord>;
  listAll(): Promise<EnquiryRecord[]>;
  /** Reviewer workflow (docs/06 §9): assign → respond → close with note trail. */
  updateStatus(id: string, status: EnquiryRecord["status"], note: string): Promise<EnquiryRecord | null>;
}

export interface EventRegistrationRecord {
  id: string;
  eventId: string;
  eventSlug: string;
  userId: string;
  registeredAt: string;
}

export interface IEventRegistrationsRepo {
  /**
   * Register a user for an event. Capacity and duplicate checks are enforced here
   * (FR-EVT-002/003) so every transport layer inherits them.
   */
  register(userId: string, event: PublicEvent): Promise<
    { ok: true; registration: EventRegistrationRecord } | { ok: false; reason: "duplicate" | "full" }
  >;
  listForUser(userId: string): Promise<EventRegistrationRecord[]>;
}

export interface IContentRepo {
  listPublishedProjects(): Promise<PublicProject[]>;
  listUpcomingEvents(now?: Date): Promise<PublicEvent[]>;
  listCampaigns(): Promise<PublicCampaign[]>;
  listProgrammes(): Promise<PublicProgramme[]>;
  impactMetrics(): Promise<ImpactMetric[]>;
  knowledgeArticles(): Promise<KnowledgeArticle[]>;
  helpContacts(): Promise<HelpContact[]>;
}

/* ────────────────── SQLite implementations ────────────────── */

const nowIso = () => new Date().toISOString();

interface ApplicationRow {
  id: string; name: string; email: string; phone: string | null; stateId: string;
  districtId: string | null; city: string | null; interests: string; availability: string;
  preferredMode: string; skills: string | null; source: string | null; consentVersion: string;
  submittedAt: string; status: string; reviewNote: string | null; decidedAt: string | null;
}

const APP_COLS = `id, name, email, phone, state_id AS stateId, district_id AS districtId, city,
  interests, availability, preferred_mode AS preferredMode, skills, source, consent_version AS consentVersion,
  submitted_at AS submittedAt, status, review_note AS reviewNote, decided_at AS decidedAt`;

// mappers read the SELECT aliases (camelCase) — the old snake_case reads
// silently produced undefined fields (surfaced by R5 scope filtering)
const rowToApplication = (r: ApplicationRow): VolunteerApplication => ({
  id: r.id, name: r.name, email: r.email, phone: r.phone, stateId: r.stateId,
  districtId: r.districtId, city: r.city, interests: JSON.parse(r.interests) as string[],
  availability: r.availability, preferredMode: r.preferredMode, skills: r.skills, source: r.source,
  consentVersion: r.consentVersion, submittedAt: r.submittedAt,
  status: r.status as VolunteerApplication["status"], reviewNote: r.reviewNote, decidedAt: r.decidedAt,
});

class VolunteerApplicationsSqlite implements IVolunteerApplicationsRepo {
  async create(input: VolunteerApplicationInput) {
    const id = randomUUID();
    st(
      `INSERT INTO volunteer_applications (id, name, email, phone, state_id, district_id, city, interests,
         availability, preferred_mode, skills, source, consent_version, submitted_at, status, review_note, decided_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'v1', ?, 'submitted', NULL, NULL)`,
    ).run(
      id, input.name, input.email, input.phone || null, input.stateId, input.districtId || null,
      input.city || null, JSON.stringify([...input.interests]), input.availability, input.preferredMode,
      input.skills || null, input.source || null, nowIso(),
    );
    return rowToApplication(st(`SELECT ${APP_COLS} FROM volunteer_applications WHERE id = ?`).get(id) as ApplicationRow);
  }
  async listAll() {
    return (st(`SELECT ${APP_COLS} FROM volunteer_applications ORDER BY submitted_at DESC, rowid DESC`).all() as ApplicationRow[])
      .map(rowToApplication);
  }
  async review(id: string, action: "approve" | "decline" | "request_info", note: string) {
    const row = st(`SELECT ${APP_COLS} FROM volunteer_applications WHERE id = ?`).get(id) as ApplicationRow | undefined;
    if (!row) return null;
    const rec = rowToApplication(row);
    // status machine (docs/07 J5): submitted→under_review→approve/decline/info_requested
    let status = rec.status;
    if (status === "submitted") status = "under_review";
    if (action === "approve") status = "approved";
    if (action === "decline") status = "declined";
    if (action === "request_info") status = "info_requested";
    st(`UPDATE volunteer_applications SET status = ?, review_note = ?, decided_at = ? WHERE id = ?`)
      .run(status, note || null, nowIso(), id);
    return rowToApplication(st(`SELECT ${APP_COLS} FROM volunteer_applications WHERE id = ?`).get(id) as ApplicationRow);
  }
}

interface ConcernRow {
  id: string; ticketNo: string; category: string; description: string; stateId: string;
  districtId: string | null; locality: string | null; observedOn: string;
  contactEmail: string | null; status: string; submittedAt: string;
}

const CONCERN_COLS = `id, ticket_no AS ticketNo, category, description, state_id AS stateId,
  district_id AS districtId, locality, observed_on AS observedOn, contact_email AS contactEmail,
  status, submitted_at AS submittedAt`;

const rowToConcern = (r: ConcernRow): ConcernRecord => ({
  id: r.id, ticketNo: r.ticketNo, category: r.category as ConcernRecord["category"],
  description: r.description, stateId: r.stateId, districtId: r.districtId, locality: r.locality,
  observedOn: r.observedOn, contactEmail: r.contactEmail, status: r.status, submittedAt: r.submittedAt,
});

class ConcernsSqlite implements IConcernsRepo {
  async create(input: ConcernReportInput) {
    const year = new Date().getFullYear();
    const ticketNo = `ECD-${year}-${String(randomInt(100000, 999999))}`;
    const id = randomUUID();
    st(
      `INSERT INTO environmental_concerns (id, ticket_no, category, description, state_id, district_id,
         locality, observed_on, contact_email, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?)`,
    ).run(
      id, ticketNo, input.category, input.description, input.stateId, input.districtId || null,
      input.locality || null, input.observedOn, input.contactEmail || null, nowIso(),
    );
    return rowToConcern(st(`SELECT ${CONCERN_COLS} FROM environmental_concerns WHERE id = ?`).get(id) as ConcernRow);
  }
  async findByTicket(ticketNo: string) {
    const row = st(`SELECT ${CONCERN_COLS} FROM environmental_concerns WHERE ticket_no = ?`).get(ticketNo) as ConcernRow | undefined;
    return row ? rowToConcern(row) : null;
  }
  async listAll() {
    // staff queue view; contact e-mail never rendered in list rows (docs/13 §4)
    return (st(`SELECT ${CONCERN_COLS} FROM environmental_concerns ORDER BY submitted_at DESC, rowid DESC`).all() as ConcernRow[])
      .map(rowToConcern)
      .map((r) => ({ ...r, contactEmail: null }));
  }
  async updateStatus(id: string, status: string, note: string) {
    void note; // resolution narrative goes to the audit trail at the API layer
    const row = st(`SELECT ${CONCERN_COLS} FROM environmental_concerns WHERE id = ?`).get(id) as ConcernRow | undefined;
    if (!row) return null;
    st(`UPDATE environmental_concerns SET status = ? WHERE id = ?`).run(status, id);
    const fresh = st(`SELECT ${CONCERN_COLS} FROM environmental_concerns WHERE id = ?`).get(id) as ConcernRow;
    return { ...rowToConcern(fresh), contactEmail: null };
  }
}

interface EnquiryRow {
  id: string; enquiryType: string; fromName: string; fromEmail: string; fromPhone: string | null;
  organisation: string | null; stateId: string | null; message: string; status: string; submittedAt: string;
}

const ENQ_COLS = `id, enquiry_type AS enquiryType, from_name AS fromName, from_email AS fromEmail,
  from_phone AS fromPhone, organisation, state_id AS stateId, message, status, submitted_at AS submittedAt`;

const rowToEnquiry = (r: EnquiryRow): EnquiryRecord => ({
  id: r.id, enquiryType: r.enquiryType as EnquiryRecord["enquiryType"], fromName: r.fromName,
  fromEmail: r.fromEmail, fromPhone: r.fromPhone, organisation: r.organisation, stateId: r.stateId,
  message: r.message, status: r.status as EnquiryRecord["status"], submittedAt: r.submittedAt,
});

class EnquiriesSqlite implements IEnquiriesRepo {
  async create(input: EnquiryInput) {
    const id = randomUUID();
    st(
      `INSERT INTO enquiries (id, enquiry_type, from_name, from_email, from_phone, organisation, state_id, message, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
    ).run(
      id, input.enquiryType, input.fromName, input.fromEmail, input.fromPhone || null,
      input.organisation || null, input.stateId || null, input.message, nowIso(),
    );
    return rowToEnquiry(st(`SELECT ${ENQ_COLS} FROM enquiries WHERE id = ?`).get(id) as EnquiryRow);
  }
  async listAll() {
    return (st(`SELECT ${ENQ_COLS} FROM enquiries ORDER BY submitted_at DESC, rowid DESC`).all() as EnquiryRow[])
      .map(rowToEnquiry);
  }  async updateStatus(id: string, status: EnquiryRecord["status"], note: string) {
    void note; // note trail is audit-logged at the API layer (docs/16 §3.7)
    const row = st(`SELECT ${ENQ_COLS} FROM enquiries WHERE id = ?`).get(id) as EnquiryRow | undefined;
    if (!row) return null;
    st(`UPDATE enquiries SET status = ? WHERE id = ?`).run(status, id);
    return rowToEnquiry(st(`SELECT ${ENQ_COLS} FROM enquiries WHERE id = ?`).get(id) as EnquiryRow);
  }
}

interface RegistrationRow {
  id: string; eventId: string; eventSlug: string; userId: string; registeredAt: string;
}

const REG_COLS = `id, event_id AS eventId, event_slug AS eventSlug, user_id AS userId, registered_at AS registeredAt`;

const rowToRegistration = (r: RegistrationRow): EventRegistrationRecord => ({
  id: r.id, eventId: r.eventId, eventSlug: r.eventSlug, userId: r.userId, registeredAt: r.registeredAt,
});

class EventRegistrationsSqlite implements IEventRegistrationsRepo {
  async register(userId: string, event: PublicEvent) {
    const duplicate = st(`SELECT id FROM event_registrations WHERE event_id = ? AND user_id = ?`).get(event.id, userId);
    if (duplicate) return { ok: false as const, reason: "duplicate" as const };
    if (event.capacity !== null) {
      const n = st(`SELECT COUNT(*) AS n FROM event_registrations WHERE event_id = ?`).get(event.id) as { n: number };
      if (n.n >= event.capacity) return { ok: false as const, reason: "full" as const };
    }
    const id = randomUUID();
    st(
      `INSERT INTO event_registrations (id, event_id, event_slug, user_id, registered_at) VALUES (?, ?, ?, ?, ?)`,
    ).run(id, event.id, event.slug, userId, nowIso());
    const row = st(`SELECT ${REG_COLS} FROM event_registrations WHERE id = ?`).get(id) as RegistrationRow;
    return { ok: true as const, registration: rowToRegistration(row) };
  }
  async listForUser(userId: string) {
    return (st(`SELECT ${REG_COLS} FROM event_registrations WHERE user_id = ? ORDER BY registered_at DESC, rowid DESC`).all(userId) as RegistrationRow[])
      .map(rowToRegistration);
  }
}

/* ── Seeded public content (SQLite tables, seeded once in db/seed.ts) ── */

class ContentSqlite implements IContentRepo {
  async listPublishedProjects() {
    return (st(`SELECT id, code, slug, title, title_hi AS titleHi, mission_area AS missionArea,
                       state_name AS stateName, district_name AS districtName, status, summary, summary_hi AS summaryHi,
                       started_on AS startedOn FROM public_projects
                WHERE status IN ('published', 'active', 'completed')`).all()) as PublicProject[];
  }
  async listUpcomingEvents(now = new Date()) {
    return (st(`SELECT id, slug, title, title_hi AS titleHi, starts_at AS startsAt, venue,
                       event_type AS eventType, capacity, status FROM public_events
                WHERE status = 'published' AND starts_at > ? ORDER BY starts_at ASC`).all(now.toISOString())) as PublicEvent[];
  }
  async listCampaigns() {
    const rows = st(`SELECT id, code, slug, title, title_hi AS titleHi, mission_area AS missionArea, summary,
                            summary_hi AS summaryHi, state_name AS stateName, starts_on AS startsOn, ends_on AS endsOn,
                            status, done, target, unit FROM public_campaigns
                     WHERE status IN ('active', 'completed')`).all() as (Omit<PublicCampaign, "progress"> & { done: number; target: number; unit: string })[];
    return rows.map(({ done, target, unit, ...c }) => ({ ...c, progress: { done, target, unit } }));
  }
  async listProgrammes() {
    return (st(`SELECT id, slug, name, name_hi AS nameHi, mission_area AS missionArea, summary,
                       project_count AS projectCount FROM public_programmes`).all()) as PublicProgramme[];
  }
  async impactMetrics() {
    return (st(`SELECT key, mission_area AS missionArea, name_en AS nameEn, name_hi AS nameHi, unit,
                       value, period_label AS periodLabel, indicator_type AS indicatorType
                FROM public_impact_metrics`).all()) as ImpactMetric[];
  }
  async knowledgeArticles() {
    return (st(`SELECT id, slug, title, title_hi AS titleHi, excerpt, excerpt_hi AS excerptHi, category,
                       mission_area AS missionArea, locale_available, published_at AS publishedAt
                FROM knowledge_articles`).all() as (Omit<KnowledgeArticle, "localeAvailable"> & { locale_available: string })[])
      .map(({ locale_available, ...a }) => ({ ...a, localeAvailable: JSON.parse(locale_available) as ("en" | "hi")[] }));
  }
  async helpContacts() {
    return (st(`SELECT id, name_en AS nameEn, name_hi AS nameHi, number,
                       when_en AS whenToUseEn, when_hi AS whenToUseHi FROM help_contacts`).all()) as HelpContact[];
  }
}

/* ── Composition root: SQLite now; Postgres swap stays a documented seam ── */

export interface Repos {
  volunteerApplications: IVolunteerApplicationsRepo;
  concerns: IConcernsRepo;
  enquiries: IEnquiriesRepo;
  eventRegistrations: IEventRegistrationsRepo;
  content: IContentRepo;
}

export function createRepos(): Repos {
  // SQLite is the interim platform store (ADR-003 amendment); repo-pg.ts
  // remains the documented seam for the Postgres migration — same interfaces,
  // selected at build time via DATABASE_URL.
  return {
    volunteerApplications: new VolunteerApplicationsSqlite(),
    concerns: new ConcernsSqlite(),
    enquiries: new EnquiriesSqlite(),
    eventRegistrations: new EventRegistrationsSqlite(),
    content: new ContentSqlite(),
  };
}

/** Singleton for request handlers. */
const globalForRepos = globalThis as unknown as { __maiteryaRepos?: Repos };
export function repos(): Repos {
  globalForRepos.__maiteryaRepos ??= createRepos();
  return globalForRepos.__maiteryaRepos;
}
