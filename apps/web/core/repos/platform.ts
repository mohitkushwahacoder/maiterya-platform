import { randomUUID } from "node:crypto";
import { st } from "@db/client";
import { isValidStateRef, isValidDistrictRef } from "../domain/geo";
import { can as canCapability, geoScope, type AuthUser } from "../auth/permissions";

/* ── Platform services (audit, notifications, users, field reports, impact) ──
   SQLite-backed implementations behind the repo seams (ADR-003 amendment).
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

export function audit(
  actor: AuthUser | null,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
  extra?: { before?: unknown; after?: unknown },
): void {
  st(
    `INSERT INTO audit_log (id, at, actor_id, actor_name, action, target_type, target_id, summary, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    nowIso(),
    actor?.id ?? null,
    actor ? actorLabel(actor) : "system",
    action,
    targetType,
    targetId,
    summary,
    extra?.before === undefined ? null : JSON.stringify(extra.before),
    extra?.after === undefined ? null : JSON.stringify(extra.after),
  );
}

export function listAudit(limit = 200): AuditEvent[] {
  return st(`SELECT id, at, actor_id AS actorId, actor_name AS actorName, action, target_type AS targetType,
                    target_id AS targetId, summary, before_json AS before, after_json AS after
             FROM audit_log ORDER BY at DESC, rowid DESC LIMIT ?`).all(limit) as AuditEvent[];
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

export function notify(userId: string, kind: string, title: string, body: string): void {
  st(
    `INSERT INTO notifications (id, user_id, kind, title, body, at, read)
     VALUES (?, ?, ?, ?, ?, ?, 0)`,
  ).run(randomUUID(), userId, kind, title, body, nowIso());
}

export function listNotifications(userId: string): Notification[] {
  return st(`SELECT id, user_id AS userId, kind, title, body, at, read = 1 AS read
             FROM notifications WHERE user_id = ? ORDER BY at DESC, rowid DESC`).all(userId) as Notification[];
}

export function markAllRead(userId: string): void {
  st(`UPDATE notifications SET read = 1 WHERE user_id = ?`).run(userId);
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

interface UserRow {
  id: string; email: string; name: string; roles: string; scopes: string;
  preferred_language: string; status: string; mfa: number; created_at: string; last_seen_at: string | null;
}

const rowToUser = (r: UserRow): UserRecord => ({
  id: r.id,
  email: r.email,
  name: r.name,
  roles: JSON.parse(r.roles) as string[],
  scopes: JSON.parse(r.scopes) as { type: string }[],
  preferredLanguage: (r.preferred_language === "hi" ? "hi" : "en") as UserRecord["preferredLanguage"],
  status: r.status === "suspended" ? "suspended" : "active",
  mfa: r.mfa === 1,
  createdAt: r.created_at,
  lastSeenAt: r.last_seen_at,
});

/** Map-shaped view for existing route code (`usersDb().get(id)`, `[...usersDb().values()]`). */
export function usersDb(): Map<string, UserRecord> {
  const rows = st(`SELECT * FROM users ORDER BY created_at ASC`).all() as UserRow[];
  const map = new Map<string, UserRecord>();
  for (const r of rows) map.set(r.id, rowToUser(r));
  return map;
}

/** Self-service registration (FR-AUTH-001): creates a volunteer-class account. */
export function registerUser(
  email: string,
  password: string,
  name: string,
  preferredLanguage: "en" | "hi",
): UserRecord | { error: "exists" | "weak_password" } {
  const existing = st(`SELECT id FROM users WHERE email = ?`).get(email.toLowerCase());
  if (existing) return { error: "exists" };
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
  st(
    `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, NULL)`,
  ).run(id, rec.email, name, JSON.stringify(rec.roles), JSON.stringify(rec.scopes), preferredLanguage, "active", nowIso());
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
  const row = st(`SELECT * FROM users WHERE id = ?`).get(targetId) as UserRow | undefined;
  if (!row) return { error: "not_found" };
  const current = rowToUser(row);
  const next = new Set(current.roles);
  if (mode === "grant") {
    // disjoint sensitive classes: a user holds at most one sensitive role
    for (const [cls, roles] of Object.entries(SENSITIVE_CLASSES)) {
      if (roles.includes(role)) {
        if (current.roles.some((r) => roles.includes(r) && r !== role) ||
            current.roles.some((r) => Object.entries(SENSITIVE_CLASSES).some(([c2, rs]) => c2 !== cls && rs.includes(r)))) {
          return { error: "sensitive_conflict" };
        }
      }
    }
    next.add(role);
  } else {
    next.delete(role);
  }
  const updated: UserRecord = { ...current, roles: [...next] };
  st(`UPDATE users SET roles = ? WHERE id = ?`).run(JSON.stringify(updated.roles), targetId);
  return updated;
}

export function touchLastSeen(id: string): void {
  st(`UPDATE users SET last_seen_at = ? WHERE id = ?`).run(nowIso(), id);
}

/* ─────────── coordinator scope assignment (R5: state/district scope enforcement) ─────────── */

export interface ScopeEntry {
  type: "global" | "state" | "district" | "project";
  ref?: string;
}

/**
 * Set a user's authoritative scope list (docs/05 §4 rule 2 enforcement seam).
 * Validation: refs must resolve to real geography (geo module) or a real
 * project; global needs no ref. The Postgres target carries the same data on
 * user_roles.scope_type/scope_ref per grant (docs/11 §identity).
 */
export function setUserScopes(
  targetId: string,
  scopes: ScopeEntry[],
  actor: AuthUser,
  reason: string,
): UserRecord | { error: "not_found" | "empty_scope" | "invalid_scope" } {
  if (scopes.length === 0) return { error: "empty_scope" };
  const row = st(`SELECT * FROM users WHERE id = ?`).get(targetId) as UserRow | undefined;
  if (!row) return { error: "not_found" };
  const current = rowToUser(row);

  const seen = new Set<string>();
  const clean: ScopeEntry[] = [];
  for (const s of scopes) {
    if (s.type === "global") {
      if (s.ref) return { error: "invalid_scope" };
      clean.push({ type: "global" });
      continue;
    }
    const ref = (s.ref ?? "").trim();
    if (!ref) return { error: "invalid_scope" };
    if (s.type === "state" && !isValidStateRef(ref)) return { error: "invalid_scope" };
    if (s.type === "district" && !isValidDistrictRef(ref)) return { error: "invalid_scope" };
    if (s.type === "project") {
      const p = st(`SELECT id FROM public_projects WHERE id = ?`).get(ref);
      if (!p) return { error: "invalid_scope" };
    }
    const key = `${s.type}:${ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({ type: s.type, ref });
  }

  const updated: UserRecord = { ...current, scopes: clean };
  st(`UPDATE users SET scopes = ? WHERE id = ?`).run(JSON.stringify(clean), targetId);
  audit(
    actor,
    "user.scope.set",
    "user",
    targetId,
    `${actorLabel(actor)} set scope of ${current.email} to ${clean.map((s) => (s.type === "global" ? "global" : `${s.type}:${s.ref}`)).join(" + ") || "none"} — reason: ${reason}`,
    { before: { scopes: current.scopes }, after: { scopes: clean } },
  );
  return updated;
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

const REPORT_COLS = `id, project_id AS projectId, activity_type AS activityType, state_id AS stateId, district_id AS districtId,
  activity_date AS activityDate, attendance_adults AS attendanceAdults, attendance_children AS attendanceChildren,
  volunteer_hours AS volunteerHours, narrative, submitter_id AS submitterId, submitter_name AS submitterName,
  status, reviewer_note AS reviewerNote, created_at AS createdAt, updated_at AS updatedAt`;

const getReport = (id: string): FieldReport | undefined =>
  st(`SELECT ${REPORT_COLS} FROM field_reports WHERE id = ?`).get(id) as FieldReport | undefined;

/** Public-by-id accessor for route-level scope checks (R5). */
export function getFieldReport(id: string): FieldReport | undefined {
  return getReport(id);
}

export function createFieldReport(input: FieldReportInput, submitter: AuthUser): FieldReport {
  const id = randomUUID();
  const now = nowIso();
  st(
    `INSERT INTO field_reports (id, project_id, activity_type, state_id, district_id, activity_date,
       attendance_adults, attendance_children, volunteer_hours, narrative, submitter_id, submitter_name,
       status, reviewer_note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NULL, ?, ?)`,
  ).run(
    id, input.projectId, input.activityType, input.stateId, input.districtId, input.activityDate,
    input.attendanceAdults, input.attendanceChildren, input.volunteerHours, input.narrative,
    submitter.id, actorLabel(submitter), now, now,
  );
  return getReport(id)!;
}

export function updateFieldReport(id: string, input: Partial<FieldReportInput>): FieldReport | null {
  const rec = getReport(id);
  // drafts autosave; returned pieces are back with the writer for rework
  if (!rec || !["draft", "returned"].includes(rec.status)) return null;
  const next: FieldReport = { ...rec, ...input, updatedAt: nowIso() };
  st(
    `UPDATE field_reports SET project_id = ?, activity_type = ?, state_id = ?, district_id = ?, activity_date = ?,
       attendance_adults = ?, attendance_children = ?, volunteer_hours = ?, narrative = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    next.projectId, next.activityType, next.stateId, next.districtId, next.activityDate,
    next.attendanceAdults, next.attendanceChildren, next.volunteerHours, next.narrative, next.updatedAt, id,
  );
  return getReport(id) ?? next;
}

export function transitionFieldReport(
  id: string,
  action: "submit" | "approve" | "return" | "reject",
  note?: string,
): { ok: true; report: FieldReport } | { ok: false; reason: "not_found" | "bad_state" } {
  const rec = getReport(id);
  if (!rec) return { ok: false, reason: "not_found" };
  const edge = REPORT_EDGE[action];
  if (!edge.from.includes(rec.status)) return { ok: false, reason: "bad_state" };
  st(
    `UPDATE field_reports SET status = ?, reviewer_note = COALESCE(?, reviewer_note), updated_at = ? WHERE id = ?`,
  ).run(edge.to, note ?? null, nowIso(), id);
  return { ok: true, report: getReport(id)! };
}

export function listFieldReports(
  opts: { submitterId?: string; stateIds?: string[]; districtIds?: string[] } = {},
): FieldReport[] {
  const conds: string[] = [];
  const params: unknown[] = [];
  if (opts.submitterId) {
    conds.push("submitter_id = ?");
    params.push(opts.submitterId);
  }
  // R5 scope filtering: rows from the user's states OR districts only
  if ((opts.stateIds?.length ?? 0) + (opts.districtIds?.length ?? 0) > 0) {
    const or: string[] = [];
    if (opts.stateIds?.length) {
      or.push(`state_id IN (${opts.stateIds.map(() => "?").join(",")})`);
      params.push(...opts.stateIds);
    }
    if (opts.districtIds?.length) {
      or.push(`district_id IN (${opts.districtIds.map(() => "?").join(",")})`);
      params.push(...opts.districtIds);
    }
    conds.push(`(${or.join(" OR ")})`);
  }
  const sql = `SELECT ${REPORT_COLS} FROM field_reports` +
    (conds.length ? ` WHERE ${conds.join(" AND ")}` : "") +
    ` ORDER BY updated_at DESC, rowid DESC`;
  return st(sql).all(...params) as FieldReport[];
}

/** Reports a user may see (R5): own submissions ∪ geography-scoped rows for
 * approver-class; global approvers see everything. Shared by the report and
 * evidence routes so visibility never diverges between them. */
export function visibleFieldReports(user: AuthUser): FieldReport[] {
  if (!canCapability(user, "field_report.approve")) return listFieldReports({ submitterId: user.id });
  const g = geoScope(user);
  if (g === "all") return listFieldReports({});
  const scoped = listFieldReports({ stateIds: g.stateIds, districtIds: g.districtIds });
  const own = listFieldReports({ submitterId: user.id });
  const map = new Map(scoped.map((r) => [r.id, r]));
  for (const r of own) map.set(r.id, r);
  return [...map.values()];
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

const OBS_COLS = `id, indicator_id AS indicatorId, period, value, source_ref AS sourceRef,
  submitter_id AS submitterId, submitted_at AS submittedAt, status, verifier_id AS verifierId, verified_at AS verifiedAt`;

export function listIndicators(): Indicator[] {
  return st(`SELECT id, key, name_en AS nameEn, name_hi AS nameHi, unit, indicator_type AS indicatorType,
                    version, definition FROM indicators`).all() as Indicator[];
}

export function createIndicator(input: Omit<Indicator, "id" | "version">): Indicator {
  const id = randomUUID();
  st(`INSERT INTO indicators (id, key, name_en, name_hi, unit, indicator_type, version, definition)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)`).run(id, input.key, input.nameEn, input.nameHi, input.unit, input.indicatorType, input.definition);
  return { ...input, id, version: 1 };
}

/** Versioned definitions: editing creates a new version, never rewrites history. */
export function newIndicatorVersion(id: string, definition: string): Indicator | null {
  const cur = st(`SELECT version FROM indicators WHERE id = ?`).get(id) as { version: number } | undefined;
  if (!cur) return null;
  st(`UPDATE indicators SET version = ?, definition = ? WHERE id = ?`).run(cur.version + 1, definition, id);
  return st(`SELECT id, key, name_en AS nameEn, name_hi AS nameHi, unit, indicator_type AS indicatorType,
                    version, definition FROM indicators WHERE id = ?`).get(id) as Indicator;
}

export function createObservation(
  indicatorId: string,
  period: string,
  value: number,
  sourceRef: string,
  submitter: AuthUser,
): Observation | { error: "indicator_not_found" } {
  const ind = st(`SELECT id FROM indicators WHERE id = ?`).get(indicatorId);
  if (!ind) return { error: "indicator_not_found" };
  const id = randomUUID();
  st(
    `INSERT INTO observations (id, indicator_id, period, value, source_ref, submitter_id, submitted_at, status, verifier_id, verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', NULL, NULL)`,
  ).run(id, indicatorId, period, value, sourceRef, submitter.id, nowIso());
  return st(`SELECT ${OBS_COLS} FROM observations WHERE id = ?`).get(id) as Observation;
}

export function verifyObservation(
  id: string,
  decision: "verify" | "reject",
  verifier: AuthUser,
): Observation | null {
  const rec = st(`SELECT ${OBS_COLS} FROM observations WHERE id = ?`).get(id) as Observation | undefined;
  if (!rec || rec.status !== "submitted") return null;
  st(`UPDATE observations SET status = ?, verifier_id = ?, verified_at = ? WHERE id = ?`)
    .run(decision === "verify" ? "verified" : "rejected", verifier.id, nowIso(), id);
  return st(`SELECT ${OBS_COLS} FROM observations WHERE id = ?`).get(id) as Observation;
}

export function listObservations(status?: Observation["status"]): Observation[] {
  const sql = `SELECT ${OBS_COLS} FROM observations` +
    (status ? ` WHERE status = ?` : "") + ` ORDER BY submitted_at DESC, rowid DESC`;
  return st(sql).all(...(status ? [status] : [])) as Observation[];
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
