import { randomUUID } from "node:crypto";
import type { AuthUser } from "../auth/permissions";

/* ── Platform services (audit, notifications, users, field reports, impact) ──
   Demo-mode in-memory implementations behind repo seams, mirroring demo.ts.
   Every state machine stays here so API routes inherit the rules. ── */

const nowIso = () => new Date().toISOString();

/* ────────────────── audit log (docs/16 §3.12) ────────────────── */

export interface AuditEvent {
  id: string;
  at: string;
  actorId: string | null;
  actorName: string;
  action: string;           // e.g. "user.role.grant"
  targetType: string;       // "user" | "article" | ...
  targetId: string;
  summary: string;          // PII-safe: masked in list views
  before?: string | null;
  after?: string | null;
}

const globalForAudit = globalThis as unknown as { __maiteryaAudit?: AuditEvent[] };
const auditDb = (): AuditEvent[] => (globalForAudit.__maiteryaAudit ??= []);

export function audit(
  actor: AuthUser | null,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
  extra?: { before?: unknown; after?: unknown },
): void {
  auditDb().unshift({
    id: randomUUID(),
    at: nowIso(),
    actorId: actor?.id ?? null,
    actorName: actor ? actorLabel(actor) : "system",
    action,
    targetType,
    targetId,
    summary,
    before: extra?.before === undefined ? null : JSON.stringify(extra.before),
    after: extra?.after === undefined ? null : JSON.stringify(extra.after),
  });
}

export function listAudit(limit = 200): AuditEvent[] {
  return auditDb().slice(0, limit);
}

export function actorLabel(user: AuthUser): string {
  if (user.roles.includes("super_admin")) return "Super Admin";
  if (user.roles.includes("admin")) return "Admin";
  if (user.roles.includes("safeguarding_officer")) return "Safeguarding Officer";
  if (user.roles.includes("finance_manager")) return "Finance Manager";
  if (user.roles.includes("content_reviewer")) return "Content Reviewer";
  if (user.roles.includes("content_editor")) return "Content Editor";
  if (user.roles.includes("programme_manager")) return "Programme Manager";
  if (user.roles.includes("state_coordinator")) return "State Coordinator";
  if (user.roles.includes("district_coordinator")) return "District Coordinator";
  if (user.roles.includes("field_worker")) return "Field Worker";
  if (user.roles.includes("partnership_manager")) return "Partnership Manager";
  return "Staff";
}

/* ────────────────── notifications (docs/06 §10) ────────────────── */

export interface Notification {
  id: string;
  userId: string;         // recipient
  kind: string;           // "application_approved" | ...
  title: string;
  body: string;
  at: string;
  read: boolean;
}

const globalForNotifs = globalThis as unknown as { __maiteryaNotifs?: Notification[] };
const notifDb = (): Notification[] => (globalForNotifs.__maiteryaNotifs ??= []);

export function notify(userId: string, kind: string, title: string, body: string): void {
  notifDb().unshift({ id: randomUUID(), userId, kind, title, body, at: nowIso(), read: false });
}

export function listNotifications(userId: string): Notification[] {
  return notifDb().filter((n) => n.userId === userId);
}

export function markAllRead(userId: string): void {
  for (const n of notifDb()) if (n.userId === userId) n.read = true;
}

/* ────────────────── users registry (docs/06 §1, docs/16 §3.1) ────────────────── */

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  roles: string[];
  scopes: { type: string }[];
  preferredLanguage: "en" | "hi";
  status: "active" | "suspended";
  mfa: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

const globalForUsers = globalThis as unknown as { __maiteryaUsers?: Map<string, UserRecord> };

function seedUsers(db: Map<string, UserRecord>) {
  const base: [string, string, string[], UserRecord["preferredLanguage"]][] = [
    ["u-admin", "admin@maiterya.example", ["admin"], "en"],
    ["u-rev", "reviewer@maiterya.example", ["programme_manager"], "en"],
    ["u-writer", "writer@maiterya.example", ["content_editor"], "en"],
    ["u-crev", "contentreview@maiterya.example", ["content_reviewer"], "en"],
  ];
  for (const [id, email, roles, lang] of base) {
    db.set(id, {
      id, email,
      name: email.split("@")[0]!,
      roles, scopes: [{ type: "global" }],
      preferredLanguage: lang,
      status: "active",
      mfa: roles.includes("admin"),
      createdAt: "2026-10-01T09:00:00.000Z",
      lastSeenAt: null,
    });
  }
}

export function usersDb(): Map<string, UserRecord> {
  const db = (globalForUsers.__maiteryaUsers ??= new Map());
  if (db.size === 0) seedUsers(db);
  return db;
}

/** Self-service registration (FR-AUTH-001): creates a volunteer-class account. */
export function registerUser(
  email: string,
  password: string,
  name: string,
  preferredLanguage: "en" | "hi",
): UserRecord | { error: "exists" | "weak_password" } {
  const db = usersDb();
  if ([...db.values()].some((u) => u.email === email.toLowerCase())) {
    return { error: "exists" };
  }
  if (password.length < 12) return { error: "weak_password" };
  const id = "u-" + randomUUID().slice(0, 8);
  const rec: UserRecord = {
    id,
    email: email.toLowerCase(),
    name,
    roles: ["volunteer"],
    scopes: [{ type: "global" }],
    preferredLanguage,
    status: "active",
    mfa: false,
    createdAt: nowIso(),
    lastSeenAt: null,
  };
  db.set(id, rec);
  return rec;
}

/** Grant/revoke with disjoint sensitive-class rules (docs/05 §4 rule 3). */
export const SENSITIVE_CLASSES: Record<string, string[]> = {
  finance: ["finance_manager"],
  safeguarding: ["safeguarding_officer"],
  user_admin: ["admin", "super_admin"],
};

export function changeRole(
  targetId: string,
  role: string,
  mode: "grant" | "revoke",
): UserRecord | { error: "not_found" | "sensitive_conflict" } {
  const db = usersDb();
  const rec = db.get(targetId);
  if (!rec) return { error: "not_found" };
  const next = new Set(rec.roles);
  if (mode === "grant") {
    // disjoint sensitive classes: a user holds at most one sensitive role
    for (const [cls, roles] of Object.entries(SENSITIVE_CLASSES)) {
      if (roles.includes(role)) {
        if (rec.roles.some((r) => roles.includes(r) && r !== role) ||
            rec.roles.some((r) => Object.entries(SENSITIVE_CLASSES).some(([c2, rs]) => c2 !== cls && rs.includes(r)))) {
          return { error: "sensitive_conflict" };
        }
      }
    }
    next.add(role);
  } else {
    next.delete(role);
  }
  const updated: UserRecord = { ...rec, roles: [...next] };
  db.set(targetId, updated);
  return updated;
}

export function touchLastSeen(id: string): void {
  const rec = usersDb().get(id);
  if (rec) usersDb().set(id, { ...rec, lastSeenAt: nowIso() });
}

/* ────────────────── field reports (docs/06 §6.1, P1) ────────────────── */

export type FieldReportStatus = "draft" | "submitted" | "returned" | "approved" | "rejected";

export interface FieldReport {
  id: string;
  projectId: string;
  activityType: "education_session" | "plantation" | "cleanup" | "survey" | "community_meeting" | "other";
  stateId: string;
  districtId: string;
  activityDate: string;
  attendanceAdults: number;
  attendanceChildren: number;
  volunteerHours: number;
  narrative: string;
  submitterId: string;
  submitterName: string;
  status: FieldReportStatus;
  reviewerNote: string | null;
  createdAt: string;
  updatedAt: string;
}

const globalForReports = globalThis as unknown as { __maiteryaFieldReports?: Map<string, FieldReport> };
const reportDb = (): Map<string, FieldReport> =>
  (globalForReports.__maiteryaFieldReports ??= new Map());

export interface FieldReportInput {
  projectId: string;
  activityType: FieldReport["activityType"];
  stateId: string;
  districtId: string;
  activityDate: string;
  attendanceAdults: number;
  attendanceChildren: number;
  volunteerHours: number;
  narrative: string;
}

const REPORT_EDGE: Record<"submit" | "approve" | "return" | "reject", { from: FieldReportStatus[]; to: FieldReportStatus }> = {
  submit: { from: ["draft", "returned"], to: "submitted" },
  approve: { from: ["submitted"], to: "approved" },
  return: { from: ["submitted"], to: "returned" },
  reject: { from: ["submitted"], to: "rejected" },
};

export function createFieldReport(input: FieldReportInput, submitter: AuthUser): FieldReport {
  const id = randomUUID();
  const rec: FieldReport = {
    id,
    projectId: input.projectId,
    activityType: input.activityType,
    stateId: input.stateId,
    districtId: input.districtId,
    activityDate: input.activityDate,
    attendanceAdults: input.attendanceAdults,
    attendanceChildren: input.attendanceChildren,
    volunteerHours: input.volunteerHours,
    narrative: input.narrative,
    submitterId: submitter.id,
    submitterName: actorLabel(submitter),
    status: "draft",
    reviewerNote: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  reportDb().set(id, rec);
  return rec;
}

export function updateFieldReport(id: string, input: Partial<FieldReportInput>): FieldReport | null {
  const db = reportDb();
  const rec = db.get(id);
  // drafts autosave; returned pieces are back with the writer for rework
  if (!rec || !["draft", "returned"].includes(rec.status)) return null;
  const next: FieldReport = {
    ...rec,
    ...input,
    updatedAt: nowIso(),
  };
  db.set(id, next);
  return next;
}

export function transitionFieldReport(
  id: string,
  action: "submit" | "approve" | "return" | "reject",
  note?: string,
): { ok: true; report: FieldReport } | { ok: false; reason: "not_found" | "bad_state" } {
  const db = reportDb();
  const rec = db.get(id);
  if (!rec) return { ok: false, reason: "not_found" };
  const edge = REPORT_EDGE[action];
  if (!edge.from.includes(rec.status)) return { ok: false, reason: "bad_state" };
  const next: FieldReport = {
    ...rec,
    status: edge.to,
    reviewerNote: note ?? rec.reviewerNote,
    updatedAt: nowIso(),
  };
  db.set(id, next);
  return { ok: true, report: next };
}

export function listFieldReports(opts: { submitterId?: string } = {}): FieldReport[] {
  const rows = [...reportDb().values()];
  const filtered = opts.submitterId ? rows.filter((r) => r.submitterId === opts.submitterId) : rows;
  return filtered.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

/* ────────────────── impact module (docs/06 §8) ────────────────── */

export interface Indicator {
  id: string;
  key: string;
  nameEn: string;
  nameHi: string;
  unit: string;
  indicatorType: "output" | "outcome";
  version: number;
  definition: string;
}

export interface Observation {
  id: string;
  indicatorId: string;
  period: string;          // "2026-Q4" | "Jul–Dec 2026"
  value: number;
  sourceRef: string;       // field report id / event id / "survey"
  submitterId: string;
  submittedAt: string;
  status: "submitted" | "verified" | "rejected";
  verifierId: string | null;
  verifiedAt: string | null;
}

const globalForIndicators = globalThis as unknown as { __maiteryaIndicators?: Map<string, Indicator> };
const indicatorDb = (): Map<string, Indicator> => {
  const db = (globalForIndicators.__maiteryaIndicators ??= new Map());
  if (db.size === 0) {
    const seeds: [string, string, string, string, Indicator["indicatorType"], string][] = [
      ["saplings_planted", "Saplings planted", "रोपे गए पौधे", "saplings", "output", "Counted per plantation event; verified by field report."],
      ["survival_rate_6m", "Sapling survival @6 months", "6 माह में जीवित दर", "%", "outcome", "Share of planted saplings alive at the six-month check."],
      ["waste_collected", "Waste collected", "एकत्रित कचरा", "kg", "output", "Weighed per clean-up event; from approved field reports."],
      ["children_reached", "Children reached", "पहुँचे बच्चे", "children", "output", "Aggregate attendance from education sessions — counts only."],
    ];
    for (const [key, en, hi, unit, type, def] of seeds) {
      const id = randomUUID();
      db.set(id, { id, key, nameEn: en, nameHi: hi, unit, indicatorType: type, version: 1, definition: def });
    }
  }
  return db;
};

const globalForObs = globalThis as unknown as { __maiteryaObservations?: Map<string, Observation> };
const observationDb = (): Map<string, Observation> =>
  (globalForObs.__maiteryaObservations ??= new Map());

export function listIndicators(): Indicator[] {
  return [...indicatorDb().values()];
}

export function createIndicator(input: Omit<Indicator, "id" | "version">): Indicator {
  const id = randomUUID();
  const rec = { ...input, id, version: 1 };
  indicatorDb().set(id, rec);
  return rec;
}

/** Versioned definitions: editing creates a new version, never rewrites history. */
export function newIndicatorVersion(id: string, definition: string): Indicator | null {
  const db = indicatorDb();
  const rec = db.get(id);
  if (!rec) return null;
  const next: Indicator = { ...rec, definition, version: rec.version + 1 };
  db.set(id, next);
  return next;
}

export function createObservation(
  indicatorId: string,
  period: string,
  value: number,
  sourceRef: string,
  submitter: AuthUser,
): Observation | { error: "indicator_not_found" } {
  if (!indicatorDb().has(indicatorId)) return { error: "indicator_not_found" };
  const id = randomUUID();
  const rec: Observation = {
    id, indicatorId, period, value, sourceRef,
    submitterId: submitter.id,
    submittedAt: nowIso(),
    status: "submitted",
    verifierId: null,
    verifiedAt: null,
  };
  observationDb().set(id, rec);
  return rec;
}

export function verifyObservation(
  id: string,
  decision: "verify" | "reject",
  verifier: AuthUser,
): Observation | null {
  const db = observationDb();
  const rec = db.get(id);
  if (!rec || rec.status !== "submitted") return null;
  const next: Observation = {
    ...rec,
    status: decision === "verify" ? "verified" : "rejected",
    verifierId: verifier.id,
    verifiedAt: nowIso(),
  };
  db.set(id, next);
  return next;
}

export function listObservations(status?: Observation["status"]): Observation[] {
  const rows = [...observationDb().values()];
  const filtered = status ? rows.filter((r) => r.status === status) : rows;
  return filtered.sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));
}

/** Public dashboard: aggregates of verified observations only (docs/06 §8.2). */
export function publicImpactSummary(): {
  indicator: { key: string; nameEn: string; nameHi: string; unit: string; indicatorType: string; definition: string; version: number };
  period: string;
  value: number;
  verifiedAt: string | null;
}[] {
  const indicators = new Map(listIndicators().map((i) => [i.id, i]));
  const verified = listObservations("verified");
  const byKeyPeriod = new Map<string, { indicatorId: string; period: string; value: number; verifiedAt: string | null }>();
  for (const o of verified) {
    const ind = indicators.get(o.indicatorId);
    if (!ind) continue;
    const mapKey = ind.key + "|" + o.period;
    // latest verified value wins per indicator+period
    const prev = byKeyPeriod.get(mapKey);
    if (!prev || (o.verifiedAt ?? "") >= (prev.verifiedAt ?? "")) {
      byKeyPeriod.set(mapKey, { indicatorId: o.indicatorId, period: o.period, value: o.value, verifiedAt: o.verifiedAt });
    }
  }
  return [...byKeyPeriod.values()].map((v) => {
    const ind = indicators.get(v.indicatorId)!;
    return {
      indicator: {
        key: ind.key, nameEn: ind.nameEn, nameHi: ind.nameHi, unit: ind.unit,
        indicatorType: ind.indicatorType, definition: ind.definition, version: ind.version,
      },
      period: v.period,
      value: v.value,
      verifiedAt: v.verifiedAt,
    };
  });
}
