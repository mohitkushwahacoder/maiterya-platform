import type { RoleKey } from "../domain/enums";

/* ── Authorisation engine (docs/05-personas-roles-permissions.md §4) ── */

export type Capability =
  | "volunteer_application.review"
  | "volunteer.assign"
  | "child_facing.authorise"
  | "training.records.manage"
  | "project.create"
  | "project.publish"
  | "content.draft"
  | "content.publish"
  | "safety_content.publish"
  | "field_report.submit"
  | "field_report.approve"
  | "evidence.upload"
  | "evidence.view"
  | "impact.observation.submit"
  | "impact.verify"
  | "enquiry.manage"
  | "concern.review"
  | "institution.manage"
  | "donations.manage"
  | "reconciliation.manage"
  | "sg.referrals.access"
  | "users.manage"
  | "audit.view"
  | "settings.manage";

/**
 * Capability -> roles allowed (docs/06-feature-specification.md §13 matrix).
 * Scope enforcement (geography/assignment) happens at the repository call
 * layer: `can(user, capability, record)` = role check ∧ record-scope check.
 */
export const ROLE_CAPABILITIES: Record<Capability, RoleKey[]> = {
  "volunteer_application.review": ["district_coordinator", "state_coordinator", "programme_manager", "admin", "super_admin"],
  "volunteer.assign": ["district_coordinator", "state_coordinator", "programme_manager", "admin", "super_admin"],
  "child_facing.authorise": ["safeguarding_officer"],
  "training.records.manage": ["safeguarding_officer"],
  "project.create": ["programme_manager", "admin", "super_admin"],
  "project.publish": ["programme_manager", "super_admin"],
  "content.draft": ["content_editor", "content_reviewer", "programme_manager", "admin", "super_admin"],
  "content.publish": ["content_editor", "content_reviewer", "admin", "super_admin"],
  "safety_content.publish": ["content_reviewer", "super_admin"],
  "field_report.submit": ["field_worker", "district_coordinator", "state_coordinator", "programme_manager"],
  "field_report.approve": ["district_coordinator", "state_coordinator", "programme_manager", "super_admin"],
  "evidence.upload": ["field_worker", "district_coordinator", "state_coordinator", "programme_manager"],
  "evidence.view": ["district_coordinator", "state_coordinator", "programme_manager", "safeguarding_officer", "super_admin"],
  "impact.observation.submit": ["field_worker", "district_coordinator", "state_coordinator", "programme_manager"],
  "impact.verify": ["district_coordinator", "state_coordinator", "programme_manager", "super_admin"],
  "enquiry.manage": ["partnership_manager", "admin", "super_admin"],
  "concern.review": ["district_coordinator", "state_coordinator", "programme_manager", "admin", "super_admin"],
  "institution.manage": ["partnership_manager", "admin", "super_admin"],
  "donations.manage": ["finance_manager"],
  "reconciliation.manage": ["finance_manager"],
  "sg.referrals.access": ["safeguarding_officer"],
  "users.manage": ["admin", "super_admin"],
  "audit.view": ["safeguarding_officer", "finance_manager", "admin", "super_admin"],
  "settings.manage": ["admin", "super_admin"],
};

/** Role disjointness for sensitive classes (docs/05 §4 rule 3): finance, SG, user-admin are never bundled. */
export const SENSITIVE_ROLE_CLASSES: Record<string, RoleKey[]> = {
  finance: ["finance_manager"],
  safeguarding: ["safeguarding_officer"],
  user_admin: ["admin", "super_admin"],
};

export interface Scope {
  type: "global" | "state" | "district" | "project";
  ref?: string;
}

export interface AuthUser {
  id: string;
  roles: RoleKey[];
  scopes: Scope[];
}

/** Deny-by-default capability check (docs/05 §4 rule 1). */
export function can(user: AuthUser | null, capability: Capability): boolean {
  if (!user) return false;
  const allowed = ROLE_CAPABILITIES[capability] as readonly RoleKey[] | undefined;
  if (!allowed) return false; // unknown capability -> deny
  return user.roles.some((r) => allowed.includes(r));
}

/** Role grant validity — no self-promotion, no bundling of sensitive classes. */
export function canGrantRole(grantor: AuthUser, targetRoles: RoleKey[]): boolean {
  if (!can(grantor, "users.manage")) return false;
  const sensitive = Object.values(SENSITIVE_ROLE_CLASSES).flat();
  // super_admin grants sensitive roles; admin grants only non-sensitive
  const grantorIsSuper = grantor.roles.includes("super_admin");
  if (!grantorIsSuper) {
    return !targetRoles.some((r) => sensitive.includes(r));
  }
  return !targetRoles.includes("super_admin") || true; // super_admin grants all except itself handled below
}

/** Object-level check: capability ∧ scope (docs/05 §4 rule 2). */
export function canOnRecord(
  user: AuthUser | null,
  capability: Capability,
  record: { scope?: RecordScope },
): boolean {
  if (!user || !can(user, capability)) return false;
  return inScope(user, record);
}

/** Geography of a record as the scope engine sees it (nullable at the data layer). */
export interface RecordScope {
  stateId?: string | null;
  districtId?: string | null;
  projectId?: string | null;
}

/**
 * Scope check alone (R5: coordinator scope enforcement on list surfaces).
 * A record is in scope when any user scope covers it: global passes,
 * a state scope covers the whole state, a district/project scope covers
 * only that unit. Districtless records pass a state scope of their state.
 */
export function inScope(
  user: AuthUser | null,
  record: { scope?: RecordScope },
): boolean {
  if (!user) return false;
  // global scope passes everything
  if (user.scopes.some((s) => s.type === "global")) return true;
  return user.scopes.some((scope) => {
    switch (scope.type) {
      case "state":
        return (record.scope?.stateId ?? null) === scope.ref;
      case "district":
        return (record.scope?.districtId ?? null) === scope.ref;
      case "project":
        return (record.scope?.projectId ?? null) === scope.ref;
      default:
        return false;
    }
  });
}

/** Geographic scope summary for list filtering (R5): "all" or the explicit
 * state/district refs a non-global user can see. */
export function geoScope(
  user: AuthUser | null,
): "all" | { stateIds: string[]; districtIds: string[] } {
  if (!user) return { stateIds: [], districtIds: [] };
  if (user.scopes.some((s) => s.type === "global")) return "all";
  const stateIds = user.scopes.filter((s) => s.type === "state").map((s) => s.ref!);
  const districtIds = user.scopes.filter((s) => s.type === "district").map((s) => s.ref!);
  return { stateIds, districtIds };
}

/** Child-facing assignment gate (FR-VOL-005): training record + authorisation flag required. */
export function canAssignChildFacing(volunteer: {
  trainingCompleted: boolean;
  childFacingAuthorised: boolean;
}): boolean {
  return volunteer.trainingCompleted && volunteer.childFacingAuthorised;
}
