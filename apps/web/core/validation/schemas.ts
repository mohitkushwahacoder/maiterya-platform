import { z } from "zod";

/* ── Public form schemas (FR-VOL-001, FR-FLD-005, FR-PART-001) ── */

const trimmed = (min: number, max: number) =>
  z.string().trim().min(min).max(max);

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export const volunteerApplicationSchema = z.object({
  name: trimmed(2, 120),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{6,20}$/, "invalid phone")
    .optional()
    .or(z.literal("")),
  stateId: trimmed(1, 36),
  districtId: trimmed(1, 36).optional().or(z.literal("")),
  city: trimmed(1, 120).optional().or(z.literal("")),
  interests: z.array(z.enum(["climate", "child_rights", "education", "plantation", "cleanup"])).min(1).max(5),
  availability: z.enum(["weekends", "weekdays", "evenings", "flexible"]),
  preferredMode: z.enum(["field", "online", "both"]),
  skills: trimmed(0, 500).optional().or(z.literal("")),
  source: trimmed(0, 120).optional().or(z.literal("")),
  cocAccepted: z.literal(true, { message: "code of conduct must be accepted" }),
  consent: z.literal(true, { message: "consent to the privacy notice is required" }),
  // honeypot: must stay empty (docs/06 §5.1)
  honeypot: z.string().max(0).optional().or(z.literal("")),
});
export type VolunteerApplicationInput = z.infer<typeof volunteerApplicationSchema>;

export const concernReportSchema = z.object({
  category: z.enum(["waste", "plastic", "water_pollution", "tree_cutting", "other"]),
  description: trimmed(20, 2000),
  stateId: trimmed(1, 36),
  districtId: trimmed(1, 36).optional().or(z.literal("")),
  locality: trimmed(0, 200).optional().or(z.literal("")),
  observedOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  contactEmail: emailSchema.optional().or(z.literal("")),
  consent: z.literal(true),
  honeypot: z.string().max(0).optional().or(z.literal("")),
});
export type ConcernReportInput = z.infer<typeof concernReportSchema>;

export const enquirySchema = z.object({
  enquiryType: z.enum(["school", "institution", "csr", "media", "general", "donation"]),
  fromName: trimmed(2, 120),
  fromEmail: emailSchema,
  fromPhone: z.string().trim().max(20).optional().or(z.literal("")),
  organisation: trimmed(0, 200).optional().or(z.literal("")),
  stateId: z.string().trim().max(36).optional().or(z.literal("")),
  message: trimmed(20, 4000),
  consent: z.literal(true),
  honeypot: z.string().max(0).optional().or(z.literal("")),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;

/* ── Auth schemas (FR-AUTH-002/003/004) ── */

export const registerSchema = z.object({
  name: trimmed(2, 120),
  email: emailSchema,
  password: z.string().min(12).max(128),
  preferredLanguage: z.enum(["en", "hi"]).default("en"),
  consent: z.literal(true),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

export const passwordResetSchema = z.object({
  token: z.string().min(20),
  password: z.string().min(12).max(128),
});

/* ── Staff actions (volunteer review: FR-VOL-002) ── */

export const applicationReviewSchema = z.object({
  action: z.enum(["approve", "decline", "request_info"]),
  note: trimmed(0, 2000).optional().or(z.literal("")),
});

export const fieldReportSchema = z.object({
  projectId: z.string().min(1),
  activityType: z.enum([
    "education_session", "plantation", "cleanup", "survey", "community_meeting", "other",
  ]),
  stateId: z.string().min(1),
  districtId: z.string().min(1),
  activityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  attendanceAdults: z.number().int().min(0).max(100000),
  attendanceChildren: z.number().int().min(0).max(100000),
  volunteerHours: z.number().min(0).max(10000).optional(),
  narrative: trimmed(20, 5000),
});

/* ── Article CMS schemas (content workflow, docs/07) ── */

const blockText = trimmed(1, 4000);

export const articleBlockSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("paragraph"), text: blockText }),
  z.object({ kind: z.literal("heading"), text: trimmed(2, 160) }),
  z.object({ kind: z.literal("list"), items: z.array(blockText).min(1).max(15) }),
  z.object({
    kind: z.literal("callout"),
    variant: z.enum(["info", "warn"]),
    title: trimmed(2, 160).optional(),
    text: blockText,
  }),
]);
export type ArticleBlockInput = z.infer<typeof articleBlockSchema>;

export const articleCreateSchema = z.object({
  title: trimmed(4, 160),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]*$/, "slug: lowercase letters, digits and hyphens only")
    .max(80)
    .optional()
    .or(z.literal("")),
  titleHi: trimmed(2, 200).optional().or(z.literal("")),
  excerpt: trimmed(20, 400),
  excerptHi: trimmed(10, 600).optional().or(z.literal("")),
  category: z.enum(["environment", "rights", "education", "health", "how-to", "research"]),
  missionArea: z.enum(["climate", "child_rights"]),
  safetyCritical: z.boolean().default(false),
  body: z.array(articleBlockSchema).min(1).max(60),
  bodyHi: z.array(articleBlockSchema).max(60).optional().nullable(),
});
export type ArticleCreateInputApi = z.infer<typeof articleCreateSchema>;

export const articleUpdateSchema = articleCreateSchema.partial();
export type ArticleUpdateInputApi = z.infer<typeof articleUpdateSchema>;

export const articleTransitionSchema = z.object({
  action: z.enum(["submit", "approve", "return", "publish", "unpublish"]),
  note: trimmed(0, 2000).optional().or(z.literal("")),
});

/* ── API error envelope (docs/12 §3) ── */

export function apiError(code: string, message: string, requestId?: string) {
  return { error: { code, message, ...(requestId ? { requestId } : {}), details: [] } };
}
