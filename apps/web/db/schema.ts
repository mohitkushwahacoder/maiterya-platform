import { z } from "zod";
import { pgTable, text, timestamp, uuid, integer, boolean, jsonb, pgEnum, index, unique } from "drizzle-orm/pg-core";

/* ── Drizzle schema mirroring docs/11-database-schema.md (main schema) ── */

export const missionArea = pgEnum("mission_area", ["climate", "child_rights"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  passwordHash: text("password_hash"),
  phone: text("phone"),
  fullName: text("full_name").notNull(),
  preferredLanguage: text("preferred_language").notNull().default("en"),
  status: text("status").notNull().default("active"),
  mfaSecret: text("mfa_secret"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const roles = pgTable("roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  description: text("description"),
  isPrivileged: boolean("is_privileged").notNull().default(false),
});

export const userRoles = pgTable("user_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  roleKey: text("role_key").notNull(),
  scopeType: text("scope_type"),
  scopeRef: text("scope_ref"),
  grantedBy: uuid("granted_by"),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  reason: text("reason"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const states = pgTable("states", {
  id: text("id").primaryKey(),
  code: text("code"),
  nameEn: text("name_en").notNull(),
  nameHi: text("name_hi").notNull(),
});

export const districts = pgTable("districts", {
  id: text("id").primaryKey(),
  stateId: text("state_id").notNull().references(() => states.id),
  nameEn: text("name_en").notNull(),
  nameHi: text("name_hi").notNull(),
});

export const programmes = pgTable("programmes", {
  id: uuid("id").defaultRandom().primaryKey(),
  missionArea: missionArea("mission_area").notNull(),
  nameEn: text("name_en").notNull(),
  nameHi: text("name_hi"),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  status: text("status").notNull().default("draft"),
  ownerId: uuid("owner_id"),
});

export const projects = pgTable("projects", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  programmeId: uuid("programme_id").references(() => programmes.id),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  missionArea: missionArea("mission_area").notNull(),
  stateId: text("state_id").references(() => states.id),
  districtId: text("district_id").references(() => districts.id),
  ownerId: uuid("owner_id"),
  startDate: text("start_date"),
  plannedEndDate: text("planned_end_date"),
  status: text("status").notNull().default("draft"),
  description: text("description"),
  objectives: jsonb("objectives"),
  isChildFacing: boolean("is_child_facing").notNull().default(false),
  budgetVisibility: text("budget_visibility").notNull().default("internal"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  eventType: text("event_type").notNull(),
  projectId: uuid("project_id").references(() => projects.id),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  venue: text("venue"),
  onlineLink: text("online_link"),
  capacity: integer("capacity"),
  registrationOpensAt: timestamp("registration_opens_at", { withTimezone: true }),
  registrationClosesAt: timestamp("registration_closes_at", { withTimezone: true }),
  isChildFacing: boolean("is_child_facing").notNull().default(false),
  eligibilityText: text("eligibility_text"),
  status: text("status").notNull().default("draft"),
  createdBy: uuid("created_by"),
});

export const eventRegistrations = pgTable("event_registrations", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").notNull().references(() => events.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  registeredAt: timestamp("registered_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("confirmed"),
}, (t) => [
  unique("event_registration_unique").on(t.eventId, t.userId),
]);

export const volunteerApplications = pgTable("volunteer_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  stateId: text("state_id").references(() => states.id),
  districtId: text("district_id").references(() => districts.id),
  city: text("city"),
  interests: jsonb("interests"),
  availability: text("availability"),
  preferredMode: text("preferred_mode"),
  skills: text("skills"),
  source: text("source"),
  consentVersion: text("consent_version").notNull().default("v1"),
  cocAcceptedVersion: text("coc_accepted_version"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("submitted"),
  reviewerId: uuid("reviewer_id"),
  reviewNote: text("review_note"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
}, (t) => [index("volunteer_application_status_idx").on(t.status)]);

export const environmentalConcerns = pgTable("environmental_concerns", {
  id: uuid("id").defaultRandom().primaryKey(),
  ticketNo: text("ticket_no").notNull().unique(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  stateId: text("state_id"),
  districtId: text("district_id"),
  locality: text("locality"),
  observedOn: text("observed_on"),
  contactEmail: text("contact_email"),
  consentVersion: text("consent_version").notNull().default("v1"),
  status: text("status").notNull().default("submitted"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
});

export const enquiries = pgTable("enquiries", {
  id: uuid("id").defaultRandom().primaryKey(),
  enquiryType: text("enquiry_type").notNull(),
  fromName: text("from_name").notNull(),
  fromEmail: text("from_email").notNull(),
  fromPhone: text("from_phone"),
  organisation: text("organisation"),
  stateId: text("state_id"),
  message: text("message").notNull(),
  consentVersion: text("consent_version").notNull().default("v1"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("new"),
  assignedTo: uuid("assigned_to"),
  slaDueAt: timestamp("sla_due_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
});

export const indicators = pgTable("indicators", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  missionArea: missionArea("mission_area").notNull(),
  nameEn: text("name_en").notNull(),
  nameHi: text("name_hi"),
  indicatorType: text("indicator_type").notNull().default("output"),
  unit: text("unit").notNull(),
  definition: text("definition"),
});

export const observations = pgTable("observations", {
  id: uuid("id").defaultRandom().primaryKey(),
  indicatorId: uuid("indicator_id").notNull().references(() => indicators.id),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  value: integer("value").notNull(),
  sourceType: text("source_type").notNull().default("manual"),
  sourceRefId: uuid("source_ref_id"),
  submittedBy: uuid("submitted_by"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  status: text("status").notNull().default("submitted"),
  verifiedBy: uuid("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
});

export const contentItems = pgTable("content_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: text("type").notNull(),
  slug: text("slug").notNull().unique(),
  category: text("category"),
  isSafetyCritical: boolean("is_safety_critical").notNull().default(false),
  status: text("status").notNull().default("draft"),
  locale: text("locale").notNull().default("en"),
  title: text("title").notNull(),
  body: text("body"),
  translationStatus: text("translation_status").notNull().default("source"),
  reviewerId: uuid("reviewer_id"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: text("id").primaryKey(), // ULID-style, set by app
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  actorUserId: uuid("actor_user_id"),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  reason: text("reason"),
  requestId: text("request_id"),
});

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  gateMetadata: jsonb("gate_metadata"),
  updatedBy: uuid("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Simplified Zod export for the module boundary. */
export const _schemaExport = z.object({});
