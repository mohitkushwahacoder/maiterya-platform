import { z } from "zod";

/* ── Domain enums (docs/11-database-schema.md §4 — single source of truth) ── */

export const MissionArea = z.enum(["climate", "child_rights"]);
export type MissionArea = z.infer<typeof MissionArea>;

export const ProjectStatus = z.enum([
  "draft", "in_review", "approved", "published", "active",
  "paused", "completed", "archived",
]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

export const ContentStatus = z.enum([
  "draft", "in_review", "approved", "scheduled", "published", "archived", "returned",
]);

export const FieldReportStatus = z.enum(["draft", "submitted", "returned", "approved", "rejected"]);

export const VolunteerApplicationStatus = z.enum([
  "submitted", "under_review", "info_requested", "approved", "declined",
]);

export const EnquiryType = z.enum(["school", "institution", "csr", "media", "general", "donation"]);
export const EnquiryStatus = z.enum(["new", "in_progress", "responded", "closed"]);

export const ConcernCategory = z.enum([
  "waste", "plastic", "water_pollution", "tree_cutting", "other",
]);
export const ConcernStatus = z.enum([
  "submitted", "under_review", "needs_info", "assigned", "action_recorded", "closed",
]);

export const RoleKey = z.enum([
  "volunteer", "donor", "field_worker", "district_coordinator", "state_coordinator",
  "programme_manager", "finance_manager", "content_editor", "content_reviewer",
  "partnership_manager", "safeguarding_officer", "admin", "super_admin",
]);
export type RoleKey = z.infer<typeof RoleKey>;

export const LocaleSchema = z.enum(["en", "hi"]);

/* ── Status machines (docs/07-user-journeys-workflows.md state diagrams) ── */

export const PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  draft: ["in_review"],
  in_review: ["approved", "draft"],
  approved: ["published", "draft"],
  published: ["active", "archived"],
  active: ["paused", "completed", "archived"],
  paused: ["active", "archived"],
  completed: ["archived"],
  archived: [],
};

export const CONTENT_TRANSITIONS: Record<string, string[]> = {
  draft: ["in_review"],
  in_review: ["approved", "returned", "draft"],
  returned: ["draft"],
  approved: ["scheduled", "published", "draft"],
  scheduled: ["published"],
  published: ["archived"],
  archived: [],
};

export const FIELD_REPORT_TRANSITIONS: Record<string, string[]> = {
  draft: ["submitted"],
  submitted: ["approved", "returned", "rejected"],
  returned: ["draft"],
  approved: [],
  rejected: [],
};

export const VOLUNTEER_APPLICATION_TRANSITIONS: Record<string, string[]> = {
  submitted: ["under_review"],
  under_review: ["approved", "declined", "info_requested"],
  info_requested: ["under_review"],
  approved: [],
  declined: [],
};

export const CAMPAIGN_STATUS = z.enum(["draft", "in_review", "approved", "active", "completed", "archived"]);
export type CampaignStatus = z.infer<typeof CAMPAIGN_STATUS>;

export const CAMPAIGN_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ["in_review"],
  in_review: ["approved", "draft"],
  approved: ["active", "draft"],
  active: ["completed", "archived"],
  completed: ["archived"],
  archived: [],
};

/* ── Institutions & partnerships (docs/06 §9 P1, docs/11 §institutions) ── */

export const InstitutionType = z.enum(["school", "college", "ngo", "corporate", "government"]);
export type InstitutionType = z.infer<typeof InstitutionType>;

export const InstitutionStatus = z.enum(["active", "inactive", "archived"]);
export type InstitutionStatus = z.infer<typeof InstitutionStatus>;

/** Institution lifecycle: partners pause and return; archived is terminal (history preserved). */
export const INSTITUTION_TRANSITIONS: Record<InstitutionStatus, InstitutionStatus[]> = {
  active: ["inactive", "archived"],
  inactive: ["active", "archived"],
  archived: [],
};

export function canTransition(
  machine: Record<string, string[]>,
  from: string,
  to: string,
): boolean {
  const allowed = machine[from] ?? [];
  return allowed.includes(to);
}
