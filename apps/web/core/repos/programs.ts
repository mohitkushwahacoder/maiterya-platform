import { randomUUID } from "node:crypto";
import { st } from "@db/client";
import { audit } from "./platform";
import { inScope, can, type AuthUser } from "../auth/permissions";
import { PROJECT_TRANSITIONS, CAMPAIGN_TRANSITIONS, canTransition } from "../domain/enums";
import type {
  ProgramCreateInput,
  ProgramUpdateInput,
  CampaignCreateInput,
  BeneficiaryCreateInput,
  BeneficiaryUpdateInput,
} from "../validation/schemas";

/* ── Programs / campaigns / beneficiaries repositories (workspace P1).
   Every mutation is permission-checked at the route layer AND audited here.
   Program & campaign lifecycle follows the enum state machines (docs/07). ── */

export interface ProgramRecord {
  id: string;
  code: string;
  slug: string;
  title: string;
  titleHi: string;
  missionArea: "climate" | "child_rights";
  stateName: string;
  districtName: string | null;
  status: string;
  summary: string;
  startedOn: string;
  earmarkable: boolean;
}

export interface CampaignRecord {
  id: string;
  code: string;
  slug: string;
  title: string;
  missionArea: "climate" | "child_rights";
  stateName: string;
  status: string;
  startsOn: string;
  endsOn: string | null;
  target: number;
  done: number;
  unit: string;
}

export interface BeneficiaryRecord {
  id: string;
  code: string;
  name: string;
  gender: string;
  ageBand: string;
  stateId: string;
  districtId: string | null;
  locality: string | null;
  programId: string | null;
  status: string;
  supportNote: string | null;
  consentOnFile: boolean;
  enrolledOn: string;
  createdByName: string;
}

/* ─────────────────────────── programs ─────────────────────────── */

const PROGRAM_COLS = `id, code, slug, title, title_hi AS titleHi, mission_area AS missionArea,
  state_name AS stateName, district_name AS districtName, status, summary,
  started_on AS startedOn, earmarkable`;

export function listPrograms(): ProgramRecord[] {
  return st(`SELECT ${PROGRAM_COLS} FROM public_projects ORDER BY started_on DESC, id`).all() as ProgramRecord[];
}

export function getProgram(id: string): ProgramRecord | null {
  return (st(`SELECT ${PROGRAM_COLS} FROM public_projects WHERE id = ?`).get(id) as ProgramRecord | undefined) ?? null;
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "program";
}

export function createProgram(user: AuthUser, input: ProgramCreateInput): ProgramRecord | { error: string } {
  const id = "p-" + randomUUID().slice(0, 8);
  const base = slugify(input.title);
  let slug = base;
  while (st(`SELECT 1 FROM public_projects WHERE slug = ?`).get(slug)) slug = `${base}-${randomUUID().slice(0, 4)}`;
  const count = (st(`SELECT COUNT(*) c FROM public_projects`).get() as { c: number }).c;
  const code = "MAI-" + String(count + 1).padStart(3, "0");
  const now = new Date().toISOString();
  st(`INSERT INTO public_projects (id, code, slug, title, title_hi, mission_area, state_name, district_name,
      status, summary, summary_hi, started_on, earmarkable)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, 0)`).run(
    id, code, slug, input.title, input.titleHi || input.title, input.missionArea,
    input.stateName, input.districtName || null, input.summary, input.summary, input.startedOn,
  );
  audit(user, "program.create", "program", id, `Program "${input.title}" created in draft`, { after: input });
  return getProgram(id)!;
}

export function updateProgram(user: AuthUser, id: string, patch: ProgramUpdateInput): ProgramRecord | null | { error: string } {
  const current = getProgram(id);
  if (!current) return null;
  st(`UPDATE public_projects SET
      title = COALESCE(?, title), title_hi = COALESCE(NULLIF(?, ''), title_hi),
      mission_area = COALESCE(?, mission_area), state_name = COALESCE(?, state_name),
      district_name = COALESCE(NULLIF(?, ''), district_name),
      summary = COALESCE(?, summary)
     WHERE id = ?`).run(
    patch.title ?? null, patch.titleHi ?? null, patch.missionArea ?? null,
    patch.stateName ?? null, patch.districtName ?? null, patch.summary ?? null, id,
  );
  audit(user, "program.update", "program", id, `Program "${current.title}" details updated`, { before: current });
  return getProgram(id);
}

export function transitionProgram(
  user: AuthUser,
  id: string,
  to: string,
): ProgramRecord | null | { error: "not_found" | "illegal" } {
  const current = getProgram(id);
  if (!current) return null;
  if (!canTransition(PROJECT_TRANSITIONS, current.status, to)) return { error: "illegal" };
  // publishing is a capability of its own (docs/05 §4)
  if ((to === "published" || to === "active") && !can(user, "project.publish")) {
    return { error: "illegal" };
  }
  st(`UPDATE public_projects SET status = ? WHERE id = ?`).run(to, id);
  audit(user, "program.transition", "program", id, `Program "${current.title}": ${current.status} → ${to}`);
  return getProgram(id);
}

/* ─────────────────────────── campaigns ─────────────────────────── */

const CAMPAIGN_COLS = `id, code, slug, title, mission_area AS missionArea, state_name AS stateName,
  status, starts_on AS startsOn, ends_on AS endsOn, target, done, unit`;

export function listCampaigns(): CampaignRecord[] {
  return st(`SELECT ${CAMPAIGN_COLS} FROM public_campaigns ORDER BY starts_on DESC, id`).all() as CampaignRecord[];
}

export function createCampaign(user: AuthUser, input: CampaignCreateInput): CampaignRecord | { error: string } {
  const id = "c-" + randomUUID().slice(0, 8);
  const base = slugify(input.title);
  let slug = base;
  while (st(`SELECT 1 FROM public_campaigns WHERE slug = ?`).get(slug)) slug = `${base}-${randomUUID().slice(0, 4)}`;
  const code = "CMP-" + String((st(`SELECT COUNT(*) c FROM public_campaigns`).get() as { c: number }).c + 1).padStart(3, "0");
  st(`INSERT INTO public_campaigns (id, code, slug, title, title_hi, mission_area, summary, summary_hi,
      state_name, starts_on, ends_on, status, done, target, unit)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?)`).run(
    id, code, slug, input.title, input.title, input.missionArea,
    input.summary, input.summary, input.stateName, input.startsOn, input.endsOn || null,
    input.target, input.unit,
  );
  audit(user, "campaign.create", "campaign", id, `Campaign "${input.title}" created in draft`, { after: input });
  return st(`SELECT ${CAMPAIGN_COLS} FROM public_campaigns WHERE id = ?`).get(id) as CampaignRecord;
}

export function transitionCampaign(
  user: AuthUser,
  id: string,
  to: string,
): CampaignRecord | null | { error: "not_found" | "illegal" } {
  const row = st(`SELECT ${CAMPAIGN_COLS} FROM public_campaigns WHERE id = ?`).get(id) as CampaignRecord | undefined;
  if (!row) return null;
  if (!canTransition(CAMPAIGN_TRANSITIONS, row.status, to)) return { error: "illegal" };
  st(`UPDATE public_campaigns SET status = ? WHERE id = ?`).run(to, id);
  audit(user, "campaign.transition", "campaign", id, `Campaign "${row.title}": ${row.status} → ${to}`);
  return st(`SELECT ${CAMPAIGN_COLS} FROM public_campaigns WHERE id = ?`).get(id) as CampaignRecord;
}

/* ─────────────────────────── beneficiaries ───────────────────────────
   Privacy-by-design: name + age band only (no birthdate), restricted access —
   coordinators see only their geography; global roles see everything.       */

const BENEFICIARY_COLS = `id, code, name, gender, age_band AS ageBand, state_id AS stateId,
  district_id AS districtId, locality, program_id AS programId, status, support_note AS supportNote,
  consent_on_file AS consentOnFile, enrolled_on AS enrolledOn, created_by_name AS createdByName`;

const BENEFICIARY_ROLES = [
  "programme_manager", "admin", "super_admin", "safeguarding_officer",
  "district_coordinator", "state_coordinator",
];

interface BeneficiaryRow extends Omit<BeneficiaryRecord, "consentOnFile"> {
  consentOnFile: number;
}

function normalize(row: BeneficiaryRow): BeneficiaryRecord {
  return { ...row, consentOnFile: row.consentOnFile === 1 };
}

export function listBeneficiaries(user: AuthUser): BeneficiaryRecord[] {
  // repo-level role gate (defense in depth — routes gate too)
  if (!user.roles.some((r) => BENEFICIARY_ROLES.includes(r as never))) return [];
  const all = st(`SELECT ${BENEFICIARY_COLS} FROM beneficiaries ORDER BY created_at DESC, id`).all() as BeneficiaryRow[];
  const global = user.scopes.some((s) => s.type === "global") ||
    user.roles.some((r) => ["programme_manager", "admin", "super_admin", "safeguarding_officer"].includes(r));
  if (global) return all.map(normalize);
  return all
    .filter((b) => inScope(user, { scope: { stateId: b.stateId, districtId: b.districtId ?? undefined } }))
    .map(normalize);
}

export function createBeneficiary(user: AuthUser, input: BeneficiaryCreateInput): BeneficiaryRecord | { error: string } {
  const id = "b-" + randomUUID().slice(0, 8);
  const code = "B-" + String((st(`SELECT COUNT(*) c FROM beneficiaries`).get() as { c: number }).c + 1).padStart(4, "0");
  const now = new Date().toISOString();
  st(`INSERT INTO beneficiaries (id, code, name, gender, age_band, state_id, district_id, locality,
      program_id, enrolled_on, status, support_note, consent_on_file, created_by, created_by_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'enrolled', ?, ?, ?, ?, ?, ?)`).run(
    id, code, input.name, input.gender, input.ageBand, input.stateId,
    input.districtId || null, input.locality || null, input.programId || null,
    now.slice(0, 10), input.supportNote || null,
    input.consentOnFile ? 1 : 0, user.id, user.roles.join(","), now, now,
  );
  audit(user, "beneficiary.create", "beneficiary", id, `Beneficiary ${code} registered (${input.ageBand}, ${input.stateId})`);
  return normalize(st(`SELECT ${BENEFICIARY_COLS} FROM beneficiaries WHERE id = ?`).get(id) as BeneficiaryRow);
}

export function updateBeneficiary(
  user: AuthUser,
  id: string,
  patch: BeneficiaryUpdateInput,
): BeneficiaryRecord | null | { error: "not_found" | "out_of_scope" | "forbidden" } {
  if (!user.roles.some((r) => BENEFICIARY_ROLES.includes(r as never))) return { error: "forbidden" };
  const row = st(`SELECT ${BENEFICIARY_COLS} FROM beneficiaries WHERE id = ?`).get(id) as BeneficiaryRow | undefined;
  if (!row) return null;
  const global = user.scopes.some((s) => s.type === "global") ||
    user.roles.some((r) => ["programme_manager", "admin", "super_admin", "safeguarding_officer"].includes(r));
  if (!global && !inScope(user, { scope: { stateId: row.stateId, districtId: row.districtId ?? undefined } })) {
    return { error: "out_of_scope" };
  }
  st(`UPDATE beneficiaries SET
      support_note = COALESCE(?, support_note),
      status = COALESCE(?, status),
      program_id = COALESCE(NULLIF(?, ''), program_id),
      consent_on_file = COALESCE(?, consent_on_file),
      updated_at = ?
     WHERE id = ?`).run(
    patch.supportNote ?? null, patch.status ?? null, patch.programId ?? null,
    patch.consentOnFile === undefined ? null : patch.consentOnFile ? 1 : 0,
    new Date().toISOString(), id,
  );
  audit(user, "beneficiary.update", "beneficiary", id, `Beneficiary ${row.code} updated (${row.name})`);
  return normalize(st(`SELECT ${BENEFICIARY_COLS} FROM beneficiaries WHERE id = ?`).get(id) as BeneficiaryRow);
}
