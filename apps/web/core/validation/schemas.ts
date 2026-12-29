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

/* ── Coordinator scope assignment (R5: state/district scope enforcement) ── */

export const scopeSetSchema = z.object({
  scopes: z
    .array(
      z.object({
        type: z.enum(["global", "state", "district", "project"]),
        ref: z.string().trim().min(1).max(64).optional(),
      }),
    )
    .min(1)
    .max(10),
  reason: trimmed(3, 500),
});
export type ScopeSetInput = z.infer<typeof scopeSetSchema>;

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

/* ── Donation schemas (docs/15 §1–§3; FR-FIN-001) ── */

export const donationOrderSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(64),
  purpose: z.enum(["general", "project"]),
  projectId: z.string().trim().min(1).max(64).optional(),
  amountInRupees: z
    .number()
    .refine((v) => Number.isInteger(Math.round(v * 100)) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "amounts must be in whole paise (max 2 decimals)")
    .refine((v) => v * 100 >= 10000, "minimum ₹100")
    .refine((v) => v * 100 <= 100000000, "maximum ₹10,00,000 per online order"),
  currency: z.literal("INR"),
  donor: z.object({
    name: trimmed(2, 120),
    email: emailSchema,
    pan: z.string().trim().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "invalid PAN format").optional().or(z.literal("")),
  }),
  consent: z.literal(true, { message: "consent to the donation data policy is required" }),
  marketingOptIn: z.boolean().default(false),
  honeypot: z.string().max(0).optional().or(z.literal("")),
});
export type DonationOrderInput = z.infer<typeof donationOrderSchema>;

export const donationGateSchema = z.object({
  enabled: z.boolean(),
  metadata: z.object({
    registration12ab: z.object({ number: trimmed(4, 40), validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    deduction80g: z.object({
      number: trimmed(4, 40),
      validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }).nullable(),
    gatewayKycCompleted: z.boolean(),
    bankVerified: z.boolean(),
    receiptWordingApproved: trimmed(4, 2000),
    approverName: trimmed(2, 120),
    bankTransferDetails: trimmed(0, 2000).nullable().optional(),
  }).optional(),
});
export type DonationGateInput = z.infer<typeof donationGateSchema>;

export const refundRecordSchema = z.object({
  donationId: z.string().trim().min(8).max(64),
  amountInRupees: z.number().refine((v) => v * 100 > 0, "positive amount"),
  reason: trimmed(4, 2000),
});

export const expenseRecordSchema = z.object({
  projectId: z.string().trim().min(1).max(64).nullable().optional(),
  category: z.enum(["programme", "fees", "other"]),
  amountInRupees: z.number().refine((v) => v * 100 > 0, "positive amount"),
  voucherRef: trimmed(2, 64),
  incurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: trimmed(0, 500).optional().or(z.literal("")),
});

/* ── Institution records (docs/06 §9 P1: type, contact, geography, links) ── */

export const institutionCreateSchema = z.object({
  name: trimmed(2, 200),
  institutionType: z.enum(["school", "college", "ngo", "corporate", "government"]),
  stateId: trimmed(1, 36),
  districtId: trimmed(1, 36).optional().or(z.literal("")),
  contactName: trimmed(2, 120),
  contactEmail: emailSchema,
  contactPhone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{6,20}$/, "invalid phone")
    .optional()
    .or(z.literal("")),
  note: trimmed(4, 2000).optional().or(z.literal("")), // optional first engagement note
});
export type InstitutionCreateInput = z.infer<typeof institutionCreateSchema>;

export const institutionUpdateSchema = z.object({
  status: z.enum(["active", "inactive", "archived"]).optional(),
  contactName: trimmed(2, 120).optional(),
  contactEmail: emailSchema.optional(),
  contactPhone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{6,20}$/, "invalid phone")
    .optional()
    .or(z.literal("")),
  reason: trimmed(3, 500),
});

export const institutionNoteSchema = z.object({
  note: trimmed(4, 2000),
});

export const institutionLinkSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  linkageNote: trimmed(0, 500).optional().or(z.literal("")),
});

export const institutionUnlinkSchema = z.object({
  projectId: z.string().trim().min(1).max(64),
  reason: trimmed(3, 500),
});

/* ── API error envelope (docs/12 §3) ── */

export function apiError(code: string, message: string, requestId?: string) {
  return { error: { code, message, ...(requestId ? { requestId } : {}), details: [] } };
}

/* ── Programs & campaigns management (workspace P1: modules, not mockups) ── */

export const programCreateSchema = z.object({
  title: trimmed(2, 120),
  titleHi: trimmed(2, 120).optional().or(z.literal("")),
  missionArea: z.enum(["climate", "child_rights"]),
  stateName: trimmed(2, 60),
  districtName: trimmed(2, 60).optional().or(z.literal("")),
  summary: trimmed(10, 1000),
  startedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD date picker format"),
});
export type ProgramCreateInput = z.infer<typeof programCreateSchema>;

export const programUpdateSchema = programCreateSchema.partial();
export type ProgramUpdateInput = z.infer<typeof programUpdateSchema>;

export const programTransitionSchema = z.object({
  to: z.enum(["in_review", "approved", "published", "active", "paused", "completed", "archived", "draft"]),
  note: trimmed(0, 300).optional(),
});
export type ProgramTransitionInput = z.infer<typeof programTransitionSchema>;

export const campaignCreateSchema = z.object({
  title: trimmed(2, 120),
  titleHi: trimmed(2, 120).optional().or(z.literal("")),
  missionArea: z.enum(["climate", "child_rights"]),
  stateName: trimmed(2, 60),
  summary: trimmed(10, 800),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD date picker format"),
  endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  target: z.number().int().min(1).max(1_000_000),
  unit: trimmed(1, 30),
});
export type CampaignCreateInput = z.infer<typeof campaignCreateSchema>;

export const campaignUpdateSchema = campaignCreateSchema.partial();
export const campaignTransitionSchema = z.object({
  to: z.enum(["in_review", "approved", "active", "completed", "archived", "draft"]),
  note: trimmed(0, 300).optional(),
});

/* ── Beneficiaries (privacy-by-design: bands not birthdates, minimal PII) ── */

export const beneficiaryCreateSchema = z.object({
  name: trimmed(2, 80),
  gender: z.enum(["female", "male", "other", "undisclosed"]),
  ageBand: z.enum(["0-5", "6-11", "12-17", "18-59", "60+"]),
  stateId: trimmed(2, 30),
  districtId: trimmed(2, 40).optional().or(z.literal("")),
  locality: trimmed(2, 80).optional().or(z.literal("")),
  programId: trimmed(2, 40).optional().or(z.literal("")),
  supportNote: trimmed(0, 1000).optional().or(z.literal("")),
  consentOnFile: z.boolean().default(false),
});
export type BeneficiaryCreateInput = z.infer<typeof beneficiaryCreateSchema>;

export const beneficiaryUpdateSchema = z.object({
  supportNote: trimmed(0, 1000).optional(),
  status: z.enum(["enrolled", "active", "alumni", "closed"]).optional(),
  programId: trimmed(2, 40).optional().or(z.literal("")),
  consentOnFile: z.boolean().optional(),
});
export type BeneficiaryUpdateInput = z.infer<typeof beneficiaryUpdateSchema>;
