import { randomUUID } from "node:crypto";
import { st } from "@db/client";
import { isValidStateRef, isValidDistrictRef, getState, getDistrict } from "../domain/geo";
import { canTransition, INSTITUTION_TRANSITIONS, type InstitutionStatus, type InstitutionType } from "../domain/enums";
import { audit, actorLabel, publicImpactSummary } from "./platform";
import { projectUtilisation, type UtilisationSummary } from "./finance";
import type { AuthUser } from "../auth/permissions";
import type { InstitutionCreateInput } from "../validation/schemas";

/* ── Institution records (docs/06 §9 P1, docs/11 §institutions, docs/16 §3.7)
   Partner registry with geography, contact, engagement history and programme
   linkages. CSR utilisation reports are generated from the SAME finance
   aggregates (docs/15 §7: "one source of truth; no separate spreadsheet
   path") and never carry donor PII (docs/15 §9 rule 3). ── */

const nowIso = () => new Date().toISOString();

export interface InstitutionRecord {
  id: string;
  name: string;
  institutionType: InstitutionType;
  stateId: string;
  districtId: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string | null;
  status: InstitutionStatus;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionLink {
  id: string;
  projectId: string;
  projectTitle: string;
  projectCode: string;
  linkageNote: string | null;
  linkedByName: string;
  linkedAt: string;
}

export interface InstitutionNote {
  id: string;
  note: string;
  authorName: string;
  at: string;
}

const INST_COLS = `id, name, institution_type AS institutionType, state_id AS stateId, district_id AS districtId,
  contact_name AS contactName, contact_email AS contactEmail, contact_phone AS contactPhone, status,
  created_by_name AS createdByName, created_at AS createdAt, updated_at AS updatedAt`;

/** Aliased SELECT rows land exactly on InstitutionRecord's shape. */
const getRow = (id: string): InstitutionRecord | undefined =>
  st(`SELECT ${INST_COLS} FROM institutions WHERE id = ?`).get(id) as InstitutionRecord | undefined;

export function getInstitution(id: string): InstitutionRecord | undefined {
  return getRow(id);
}

export function listInstitutions(
  opts: { type?: InstitutionType; status?: InstitutionStatus } = {},
): InstitutionRecord[] {
  const conds: string[] = [];
  const params: unknown[] = [];
  if (opts.type) {
    conds.push("institution_type = ?");
    params.push(opts.type);
  }
  if (opts.status) {
    conds.push("status = ?");
    params.push(opts.status);
  }
  const sql = `SELECT ${INST_COLS} FROM institutions` +
    (conds.length ? ` WHERE ${conds.join(" AND ")}` : "") +
    ` ORDER BY name COLLATE NOCASE ASC`;
  return st(sql).all(...params) as InstitutionRecord[];
}

export function createInstitution(
  input: InstitutionCreateInput,
  actor: AuthUser,
): InstitutionRecord | { error: "invalid_geo" } {
  if (!isValidStateRef(input.stateId)) return { error: "invalid_geo" };
  if (input.districtId && !isValidDistrictRef(input.districtId)) return { error: "invalid_geo" };
  const id = randomUUID();
  const now = nowIso();
  st(
    `INSERT INTO institutions (id, name, institution_type, state_id, district_id, contact_name, contact_email,
       contact_phone, status, created_by, created_by_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
  ).run(
    id, input.name, input.institutionType, input.stateId, input.districtId || null,
    input.contactName, input.contactEmail, input.contactPhone || null,
    actor.id, actorLabel(actor), now, now,
  );
  if (input.note) {
    st(`INSERT INTO institution_notes (id, institution_id, note, author_id, author_name, at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(randomUUID(), id, input.note, actor.id, actorLabel(actor), now);
  }
  audit(
    actor,
    "institution.create",
    "institution",
    id,
    `${actorLabel(actor)} created institution ${input.name} (${input.institutionType}, ${stateLabel(input.stateId)}${input.districtId ? "/" + districtLabel(input.districtId) : ""})`,
    { after: { name: input.name, type: input.institutionType, stateId: input.stateId, districtId: input.districtId || null } },
  );
  return getInstitution(id)!;
}

/** Contact corrections + status transitions on one endpoint; both audit-logged. */
export function updateInstitution(
  id: string,
  patch: { status?: InstitutionStatus; contactName?: string; contactEmail?: string; contactPhone?: string | null },
  actor: AuthUser,
  reason: string,
): InstitutionRecord | { error: "not_found" | "bad_state" } {
  const before = getRow(id);
  if (!before) return { error: "not_found" };
  const current = before;

  if (patch.status !== undefined) {
    if (!canTransition(INSTITUTION_TRANSITIONS, current.status, patch.status)) {
      return { error: "bad_state" };
    }
    st(`UPDATE institutions SET status = ?, updated_at = ? WHERE id = ?`).run(patch.status, nowIso(), id);
    audit(
      actor,
      "institution.status",
      "institution",
      id,
      `${actorLabel(actor)} set ${current.name} ${current.status} → ${patch.status} — reason: ${reason}`,
      { before: { status: current.status }, after: { status: patch.status, reason } },
    );
  }

  const contact: { contactName?: string; contactEmail?: string; contactPhone?: string | null } = {};
  if (patch.contactName !== undefined && patch.contactName !== current.contactName) contact.contactName = patch.contactName;
  if (patch.contactEmail !== undefined && patch.contactEmail !== current.contactEmail) contact.contactEmail = patch.contactEmail;
  if (patch.contactPhone !== undefined && (patch.contactPhone || null) !== current.contactPhone) contact.contactPhone = patch.contactPhone || null;
  if (Object.keys(contact).length > 0) {
    st(`UPDATE institutions SET contact_name = ?, contact_email = ?, contact_phone = ?, updated_at = ? WHERE id = ?`)
      .run(
        contact.contactName ?? current.contactName,
        contact.contactEmail ?? current.contactEmail,
        contact.contactPhone !== undefined ? contact.contactPhone : current.contactPhone,
        nowIso(),
        id,
      );
    audit(
      actor,
      "institution.update",
      "institution",
      id,
      `${actorLabel(actor)} updated contact details of ${current.name} — reason: ${reason}`,
      { before: { contactName: current.contactName, contactEmail: current.contactEmail, contactPhone: current.contactPhone }, after: contact },
    );
  }
  return getInstitution(id)!;
}

export function addInstitutionNote(id: string, note: string, actor: AuthUser): InstitutionNote | { error: "not_found" } {
  const inst = getRow(id);
  if (!inst) return { error: "not_found" };
  const noteId = randomUUID();
  st(`INSERT INTO institution_notes (id, institution_id, note, author_id, author_name, at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(noteId, id, note, actor.id, actorLabel(actor), nowIso());
  audit(
    actor,
    "institution.note",
    "institution",
    id,
    `${actorLabel(actor)} logged engagement note on ${inst.name}: ${note.slice(0, 120)}`,
  );
  return { id: noteId, note, authorName: actorLabel(actor), at: nowIso() };
}

function projectExists(projectId: string): boolean {
  return !!st(`SELECT id FROM public_projects WHERE id = ?`).get(projectId);
}

/** Projects available for linking (published/active/completed). */
export function linkableProjects(): { id: string; title: string; code: string }[] {
  return st(`SELECT id, title, code FROM public_projects
             WHERE status IN ('published', 'active', 'completed') ORDER BY title COLLATE NOCASE ASC`)
    .all() as { id: string; title: string; code: string }[];
}

export function linkProject(
  id: string,
  projectId: string,
  linkageNote: string | undefined,
  actor: AuthUser,
): InstitutionLink | { error: "not_found" | "bad_project" | "duplicate" } {
  const inst = getRow(id);
  if (!inst) return { error: "not_found" };
  if (!projectExists(projectId)) return { error: "bad_project" };
  const dup = st(`SELECT id FROM institution_links WHERE institution_id = ? AND project_id = ?`).get(id, projectId);
  if (dup) return { error: "duplicate" };
  const linkId = randomUUID();
  st(
    `INSERT INTO institution_links (id, institution_id, project_id, linkage_note, linked_by, linked_by_name, linked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(linkId, id, projectId, linkageNote || null, actor.id, actorLabel(actor), nowIso());
  audit(
    actor,
    "institution.link",
    "institution",
    id,
    `${actorLabel(actor)} linked ${inst.name} to project ${projectId}${linkageNote ? ` — ${linkageNote.slice(0, 100)}` : ""}`,
    { after: { projectId, linkageNote: linkageNote || null } },
  );
  return institutionLinks(id).find((l) => l.id === linkId)!;
}

export function unlinkProject(
  id: string,
  projectId: string,
  actor: AuthUser,
  reason: string,
): { ok: true } | { error: "not_found" | "bad_project" } {
  const inst = getRow(id);
  if (!inst) return { error: "not_found" };
  const link = st(`SELECT id FROM institution_links WHERE institution_id = ? AND project_id = ?`).get(id, projectId);
  if (!link) return { error: "bad_project" };
  st(`DELETE FROM institution_links WHERE institution_id = ? AND project_id = ?`).run(id, projectId);
  audit(
    actor,
    "institution.unlink",
    "institution",
    id,
    `${actorLabel(actor)} unlinked ${inst.name} from project ${projectId} — reason: ${reason}`,
    { before: { projectId }, after: { projectId, reason } },
  );
  return { ok: true };
}

export function institutionLinks(id: string): InstitutionLink[] {
  return st(
    `SELECT l.id, l.project_id AS projectId, p.title AS projectTitle, p.code AS projectCode,
            l.linkage_note AS linkageNote, l.linked_by_name AS linkedByName, l.linked_at AS linkedAt
     FROM institution_links l JOIN public_projects p ON p.id = l.project_id
     WHERE l.institution_id = ? ORDER BY l.linked_at ASC, l.id ASC`,
  ).all(id) as InstitutionLink[];
}

export function institutionNotes(id: string): InstitutionNote[] {
  return st(
    `SELECT id, note, author_name AS authorName, at FROM institution_notes
     WHERE institution_id = ? ORDER BY at DESC, id DESC LIMIT 100`,
  ).all(id) as InstitutionNote[];
}

/* ────────────────── CSR utilisation reporting (docs/15 §7) ──────────────────
   Generated from the same aggregates the finance module computes — never a
   separate spreadsheet path — and restricted to figures: no donor identities
   reach partnership-class surfaces (docs/15 §9 rule 3). ── */

export interface CsrProjectLine {
  projectId: string;
  code: string;
  title: string;
  missionArea: string;
  stateName: string;
  receivedPaise: number;
  refundedPaise: number;
  spentPaise: number;
  balancePaise: number;
}

export interface CsrUtilisationReport {
  institution: InstitutionRecord;
  generatedAt: string;
  period: { from: string; to: string };
  projects: CsrProjectLine[];
  totals: { receivedPaise: number; refundedPaise: number; spentPaise: number; balancePaise: number };
  impact: { name: string; unit: string; value: number; periodLabel: string; verified: true }[];
}

export function csrUtilisationReport(institutionId: string): CsrUtilisationReport | { error: "not_found" } {
  const inst = getInstitution(institutionId);
  if (!inst) return { error: "not_found" };
  const links = institutionLinks(institutionId);

  // period: earliest link date → today (the engagement window being reported)
  const to = nowIso().slice(0, 10);
  const from = links.length
    ? links.map((l) => l.linkedAt.slice(0, 10)).sort()[0]!
    : inst.createdAt.slice(0, 10);

  const lines: CsrProjectLine[] = [];
  for (const link of links) {
    const u = projectUtilisation(link.projectId);
    if (!u) continue;
    const p = st(`SELECT code, mission_area AS missionArea, state_name AS stateName FROM public_projects WHERE id = ?`)
      .get(link.projectId) as { code: string; missionArea: string; stateName: string };
    lines.push({
      projectId: link.projectId,
      code: p.code,
      title: link.projectTitle,
      missionArea: p.missionArea,
      stateName: p.stateName,
      receivedPaise: u.receivedPaise,
      refundedPaise: u.refundedPaise,
      spentPaise: u.spentPaise,
      balancePaise: u.balancePaise,
    });
  }

  const totals = lines.reduce(
    (acc, l) => ({
      receivedPaise: acc.receivedPaise + l.receivedPaise,
      refundedPaise: acc.refundedPaise + l.refundedPaise,
      spentPaise: acc.spentPaise + l.spentPaise,
      balancePaise: acc.balancePaise + l.balancePaise,
    }),
    { receivedPaise: 0, refundedPaise: 0, spentPaise: 0, balancePaise: 0 },
  );

  // verified impact evidence: the public dashboard aggregates (one source of
  // truth), restricted to the mission areas of the linked projects
  const areas = new Set(lines.map((l) => l.missionArea));
  const impact = publicImpactSummary()
    .map((a) => ({
      name: a.indicator.nameEn,
      unit: a.indicator.unit,
      value: a.value,
      periodLabel: a.period,
      verified: true as const,
      missionArea: a.indicator.indicatorType === "outcome" ? "outcome" : "output",
      key: a.indicator.key,
    }))
    .filter((m) => {
      // match the seeded public dashboard rows for the linked mission areas
      const row = st(`SELECT mission_area FROM public_impact_metrics WHERE key = ?`).get(m.key) as { mission_area: string } | undefined;
      return row ? areas.has(row.mission_area) : false;
    })
    .map(({ name, unit, value, periodLabel, verified }) => ({ name, unit, value, periodLabel, verified }));

  return {
    institution: inst,
    generatedAt: nowIso(),
    period: { from, to },
    projects: lines,
    totals,
    impact,
  };
}

/* ── geography labels for audit summaries ── */
function stateLabel(ref: string): string {
  return getState(ref)?.nameEn ?? ref;
}
function districtLabel(ref: string): string {
  return getDistrict(ref)?.nameEn ?? ref;
}
