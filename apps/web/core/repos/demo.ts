import { randomUUID, randomInt } from "node:crypto";
import type { VolunteerApplicationInput } from "../validation/schemas";
import type { EnquiryInput } from "../validation/schemas";
import type { ConcernReportInput } from "../validation/schemas";

/* ── Repository seam (docs/10 §2): core/ never touches transport or DB drivers.
   Demo repositories (in-memory) run when no DATABASE_URL is configured, so the
   app builds and serves without a live Postgres. Postgres-backed repositories
   attach at the same interface when DATABASE_URL is set (see repo-pg.ts). ── */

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

/* ────────────────── demo (in-memory) implementations ────────────────── */

const nowIso = () => new Date().toISOString();

class VolunteerApplicationsDemo implements IVolunteerApplicationsRepo {
  private rows: VolunteerApplication[] = [];
  async create(input: VolunteerApplicationInput) {
    const row: VolunteerApplication = {
      id: randomUUID(),
      name: input.name,
      email: input.email,
      phone: input.phone || null,
      stateId: input.stateId,
      districtId: input.districtId || null,
      city: input.city || null,
      interests: [...input.interests],
      availability: input.availability,
      preferredMode: input.preferredMode,
      skills: input.skills || null,
      source: input.source || null,
      consentVersion: "v1",
      submittedAt: nowIso(),
      status: "submitted",
      reviewNote: null,
      decidedAt: null,
    };
    this.rows.push(row);
    return row;
  }
  async listAll() { return [...this.rows]; }
  async review(id: string, action: "approve" | "decline" | "request_info", note: string) {
    const row = this.rows.find((r) => r.id === id);
    if (!row) return null;
    // status machine (docs/07 J5): submitted→under_review→approve/decline/info_requested
    if (row.status === "submitted") row.status = "under_review";
    if (action === "approve") row.status = "approved";
    if (action === "decline") row.status = "declined";
    if (action === "request_info") row.status = "info_requested";
    row.reviewNote = note || null;
    row.decidedAt = nowIso();
    return row;
  }
}

class ConcernsDemo implements IConcernsRepo {
  private rows: ConcernRecord[] = [];
  async create(input: ConcernReportInput) {
    const year = new Date().getFullYear();
    const ticketNo = `ECD-${year}-${String(randomInt(100000, 999999))}`;
    const row: ConcernRecord = {
      id: randomUUID(),
      ticketNo,
      category: input.category,
      description: input.description,
      stateId: input.stateId,
      districtId: input.districtId || null,
      locality: input.locality || null,
      observedOn: input.observedOn,
      contactEmail: input.contactEmail || null,
      status: "submitted",
      submittedAt: nowIso(),
    };
    this.rows.push(row);
    return row;
  }
  async findByTicket(ticketNo: string) {
    return this.rows.find((r) => r.ticketNo === ticketNo) ?? null;
  }
  async listAll() {
    // staff queue view; contact e-mail never rendered in list rows (docs/13 §4)
    return this.rows.map((r) => ({ ...r, contactEmail: null }));
  }
  async updateStatus(id: string, status: string, note: string) {
    void note; // resolution narrative goes to the audit trail at the API layer
    const row = this.rows.find((r) => r.id === id);
    if (!row) return null;
    row.status = status;
    return { ...row, contactEmail: null };
  }
}

class EnquiriesDemo implements IEnquiriesRepo {
  private rows: EnquiryRecord[] = [];
  async create(input: EnquiryInput) {
    const row: EnquiryRecord = {
      id: randomUUID(),
      enquiryType: input.enquiryType,
      fromName: input.fromName,
      fromEmail: input.fromEmail,
      fromPhone: input.fromPhone || null,
      organisation: input.organisation || null,
      stateId: input.stateId || null,
      message: input.message,
      status: "new",
      submittedAt: nowIso(),
    };
    this.rows.push(row);
    return row;
  }
  async listAll() { return [...this.rows]; }
  async updateStatus(id: string, status: EnquiryRecord["status"], note: string) {
    void note; // note trail is audit-logged at the API layer (docs/16 §3.7)
    const row = this.rows.find((r) => r.id === id);
    if (!row) return null;
    row.status = status;
    return { ...row };
  }
}

class EventRegistrationsDemo implements IEventRegistrationsRepo {
  private rows: EventRegistrationRecord[] = [];
  async register(userId: string, event: PublicEvent) {
    const duplicate = this.rows.some((r) => r.eventId === event.id && r.userId === userId);
    if (duplicate) return { ok: false as const, reason: "duplicate" as const };
    if (event.capacity !== null && this.rows.filter((r) => r.eventId === event.id).length >= event.capacity) {
      return { ok: false as const, reason: "full" as const };
    }
    const registration: EventRegistrationRecord = {
      id: randomUUID(),
      eventId: event.id,
      eventSlug: event.slug,
      userId,
      registeredAt: nowIso(),
    };
    this.rows.push(registration);
    return { ok: true as const, registration };
  }
  async listForUser(userId: string) {
    return this.rows.filter((r) => r.userId === userId).map((r) => ({ ...r }));
  }
}

/* ── Seeded public content (demo data — replace via Postgres repos in staging) ── */

const DEMO_PROJECTS: PublicProject[] = [
  {
    id: "p1", code: "CLM-2027-001", slug: "green-schools-jaipur",
    title: "Green Schools — Jaipur", titleHi: "हरित विद्यालय — जयपुर",
    missionArea: "climate", stateName: "Rajasthan", districtName: "Jaipur",
    status: "active",
    summary: "Plantation and waste-segregation work across 12 government schools, with student eco-clubs maintaining the saplings.",
    summaryHi: "12 राजकीय विद्यालयों में वृक्षारोपण और कचरा पृथक्करण, छात्र इको-क्लब द्वारा पौधों की देखभाल।",
    startedOn: "2026-07-01",
  },
  {
    id: "p2", code: "CLM-2026-018", slug: "yamuna-cleanup-delhi",
    title: "Yamuna Bank Clean-up — Delhi", titleHi: "यमुना तट सफाई — दिल्ली",
    missionArea: "climate", stateName: "Delhi", districtName: "East Delhi",
    status: "published",
    summary: "Weekend clean-up drives with community volunteers; waste weighed, segregated and handed to authorised recyclers.",
    summaryHi: "समुदाय स्वयंसेवकों के साथ सप्ताहांत सफाई अभियान; कचरा तौला, पृथक किया और अधिकृत रीसाइकलरों को सौंपा गया।",
    startedOn: "2026-10-01",
  },
  {
    id: "p3", code: "CHR-2027-004", slug: "know-your-rights-rajasthan",
    title: "Know Your Rights — Rajasthan Schools", titleHi: "अपने अधिकार जानें — राजस्थान विद्यालय",
    missionArea: "child_rights", stateName: "Rajasthan", districtName: "Ajmer",
    status: "active",
    summary: "Child-rights awareness sessions using NCPCR-aligned material, for students, teachers and parents.",
    summaryHi: "छात्रों, शिक्षकों और माता-पिता के लिए NCPCR-संगत सामग्री से बाल अधिकार जागरूकता सत्र।",
    startedOn: "2026-08-15",
  },
];

const DEMO_EVENTS: PublicEvent[] = [
  {
    id: "e1", slug: "plantation-drive-mansarovar",
    title: "Plantation Drive — Mansarovar Park", titleHi: "वृक्षारोपण अभियान — मानसरोवर पार्क",
    startsAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    venue: "Mansarovar Central Park, Jaipur", eventType: "drive",
    capacity: 60, status: "published",
  },
  {
    id: "e2", slug: "child-rights-workshop-ajmer",
    title: "Child Rights Workshop for Teachers — Ajmer", titleHi: "शिक्षकों हेतु बाल अधिकार कार्यशाला — अजमेर",
    startsAt: new Date(Date.now() + 14 * 86400000).toISOString(),
    venue: "District Institute of Education, Ajmer", eventType: "workshop",
    capacity: 40, status: "published",
  },
];

const DEMO_IMPACT: ImpactMetric[] = [
  { key: "saplings_planted", missionArea: "climate", nameEn: "Saplings planted", nameHi: "रोपे गए पौधे", unit: "saplings", value: 1840, periodLabel: "Jul–Dec 2026", indicatorType: "output" },
  { key: "survival_rate_6m", missionArea: "climate", nameEn: "Sapling survival @6 months", nameHi: "6 माह में पौधा जीवित दर", unit: "%", value: 82, periodLabel: "2026 checks", indicatorType: "outcome" },
  { key: "waste_collected", missionArea: "climate", nameEn: "Waste collected", nameHi: "एकत्रित कचरा", unit: "kg", value: 3125, periodLabel: "Oct–Dec 2026", indicatorType: "output" },
  { key: "children_reached", missionArea: "child_rights", nameEn: "Children reached (sessions)", nameHi: "पहुँचे बच्चे (सत्र)", unit: "children", value: 950, periodLabel: "Aug–Dec 2026", indicatorType: "output" },
];

const DEMO_KNOWLEDGE: KnowledgeArticle[] = [
  {
    id: "k1", slug: "why-trees-matter",
    title: "Why trees matter in Indian cities", titleHi: "भारतीय शहरों में पेड़ क्यों महत्वपूर्ण हैं",
    excerpt: "Heat, air and water — what one street tree changes, and how community plantation survives beyond the photo-op.",
    excerptHi: "गर्मी, हवा और पानी — एक सड़क का पेड़ क्या बदलता है, और सामुदायिक वृक्षारोपण फ़ोटो के बाद भी कैसे जीवित रहता है।",
    category: "environment", missionArea: "climate", localeAvailable: ["en", "hi"],
    publishedAt: "2026-09-10",
  },
  {
    id: "k2", slug: "right-to-education-explained",
    title: "The Right to Education, explained simply", titleHi: "शिक्षा का अधिकार, सरल भाषा में",
    excerpt: "What RTE means for a child aged 6–14, what schools must provide, and where to ask if something is wrong.",
    excerptHi: "6–14 वर्ष के बच्चे के लिए RTE का अर्थ, विद्यालय क्या प्रदान करेंगे, और कुछ ग़लत होने पर कहाँ पूछें।",
    category: "rights", missionArea: "child_rights", localeAvailable: ["en", "hi"],
    publishedAt: "2026-11-02",
  },
  {
    id: "k3", slug: "plastic-and-your-locality",
    title: "Plastic in your locality: what actually helps",
    titleHi: "आपके क्षेत्र में प्लास्टिक: वास्तव में क्या मदद करता है",
    excerpt: "Segregation at source, the role of recyclers, and how to raise a concern that gets acted on.",
    excerptHi: "स्रोत पर पृथक्करण, रीसाइकलरों की भूमिका, और ऐसी शिकायत कैसे करें जिस पर कार्रवाई हो।",
    category: "environment", missionArea: "climate", localeAvailable: ["en"],
    publishedAt: "2026-12-01",
  },
];

/** Verified official help contacts (docs/14 §3 — 112 primary, 1098 alongside). */
const HELP_CONTACTS: HelpContact[] = [
  {
    id: "h112", nameEn: "Emergency Response Support System", nameHi: "आपातकालीन प्रतिक्रिया सहायता प्रणाली",
    number: "112",
    whenToUseEn: "Any immediate danger to a child or anyone else.",
    whenToUseHi: "किसी बच्चे या किसी अन्य व्यक्ति को तत्काल खतरा।",
  },
  {
    id: "h1098", nameEn: "Child Helpline", nameHi: "चाइल्ड हेल्पलाइन",
    number: "1098",
    whenToUseEn: "A child needs help, protection, or someone to talk to.",
    whenToUseHi: "किसी बच्चे को मदद, सुरक्षा या बात करने के लिए किसी की ज़रूरत।",
  },
];

/** Campaigns (blueprint §4.5): public-facing initiatives with measurable targets. */
const DEMO_CAMPAIGNS: PublicCampaign[] = [
  {
    id: "cp1", code: "CAMP-2026-011", slug: "green-india-10000-trees",
    title: "Green India — 10,000 Trees", titleHi: "हरित भारत — 10,000 पेड़",
    missionArea: "climate",
    summary: "Community plantation across Delhi–NCR and Rajasthan with survival checks at fixed intervals.",
    summaryHi: "दिल्ली–NCR और राजस्थान में सामुदायिक वृक्षारोपण, निश्चित अंतराल पर जीवित दर जाँच सहित।",
    stateName: "Delhi · Rajasthan", startsOn: "2026-06-05", endsOn: "2027-06-30", status: "active",
    progress: { done: 1840, target: 10000, unit: "saplings" },
  },
  {
    id: "cp2", code: "CAMP-2026-023", slug: "every-child-deserves-education",
    title: "Every Child Deserves Education", titleHi: "हर बच्चा शिक्षा का हकदार है",
    missionArea: "child_rights",
    summary: "Enrolment-support and awareness sessions with schools and parents across three states.",
    summaryHi: "तीन राज्यों में विद्यालयों और माता-पिता के साथ नामांकन-सहायता और जागरूकता सत्र।",
    stateName: "Rajasthan · Uttar Pradesh · Karnataka", startsOn: "2026-09-01", endsOn: "2027-03-31", status: "active",
    progress: { done: 950, target: 2000, unit: "children reached" },
  },
];

const DEMO_PROGRAMMES: PublicProgramme[] = [
  {
    id: "pr1", slug: "green-schools", name: "Green Schools Programme", nameHi: "हरित विद्यालय कार्यक्रम",
    missionArea: "climate",
    summary: "Eco-clubs, plantation and waste-segregation practice in government schools.",
    projectCount: 12,
  },
  {
    id: "pr2", slug: "clean-communities", name: "Clean Communities Initiative", nameHi: "स्वच्छ समुदाय पहल",
    missionArea: "climate",
    summary: "Neighbourhood clean-up drives with waste weighed and routed to authorised recyclers.",
    projectCount: 9,
  },
  {
    id: "pr3", slug: "know-your-rights", name: "Know Your Rights Programme", nameHi: "अपने अधिकार जानें कार्यक्रम",
    missionArea: "child_rights",
    summary: "Rights-awareness sessions in schools and communities with NCPCR-aligned material.",
    projectCount: 7,
  },
];

class ContentDemo implements IContentRepo {
  async listPublishedProjects() {
    return DEMO_PROJECTS.filter((p) => ["published", "active", "completed"].includes(p.status));
  }
  async listUpcomingEvents(now = new Date()) {
    return DEMO_EVENTS.filter((e) => new Date(e.startsAt) > now && e.status === "published");
  }
  async listCampaigns() {
    return DEMO_CAMPAIGNS.filter((c) => ["active", "completed"].includes(c.status));
  }
  async listProgrammes() { return DEMO_PROGRAMMES; }
  async impactMetrics() { return DEMO_IMPACT; }
  async knowledgeArticles() { return DEMO_KNOWLEDGE; }
  async helpContacts() { return HELP_CONTACTS; }
}

/* ── Composition root: swap demo -> Postgres when DATABASE_URL is present ── */

export interface Repos {
  volunteerApplications: IVolunteerApplicationsRepo;
  concerns: IConcernsRepo;
  enquiries: IEnquiriesRepo;
  eventRegistrations: IEventRegistrationsRepo;
  content: IContentRepo;
}

export function createRepos(): Repos {
  // Postgres-backed repositories (repo-pg.ts) are a documented seam (docs/10 §2),
  // not yet implemented — DATABASE_URL is ignored and demo repos are used until then.
  // Wire-up will happen as a static import selected at build time, not a runtime require.
  return {
    volunteerApplications: new VolunteerApplicationsDemo(),
    concerns: new ConcernsDemo(),
    enquiries: new EnquiriesDemo(),
    eventRegistrations: new EventRegistrationsDemo(),
    content: new ContentDemo(),
  };
}

/** Singleton for request handlers. */
const globalForRepos = globalThis as unknown as { __maiteryaRepos?: Repos };
export function repos(): Repos {
  globalForRepos.__maiteryaRepos ??= createRepos();
  return globalForRepos.__maiteryaRepos;
}
