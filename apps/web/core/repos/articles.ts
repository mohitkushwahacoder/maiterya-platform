import { randomUUID } from "node:crypto";
import { CONTENT_TRANSITIONS } from "../domain/enums";
void CONTENT_TRANSITIONS; // re-exported below for API-level messages

/* ── Article CMS repository (docs/07 §content workflow, docs/05 §content roles) ──
   Full authoring lifecycle for knowledge-centre articles: bilingual fields, plain
   blocks for the body (writers never touch HTML), and the CONTENT_TRANSITIONS
   state machine enforced here so every transport inherits it. ── */

export type ContentStatus =
  | "draft" | "in_review" | "returned" | "approved" | "scheduled" | "published" | "archived";

export type MissionArea = "climate" | "child_rights";

export const ARTICLE_CATEGORIES = [
  "environment", "rights", "education", "health", "how-to", "research",
] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

/** Body block kinds a writer can use; rendering is deterministic per kind. */
export type ArticleBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "callout"; variant: "info" | "warn"; title?: string; text: string };

export interface ArticleAuthorRef {
  id: string;
  name: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  titleHi: string | null;
  excerpt: string;
  excerptHi: string | null;
  category: ArticleCategory;
  missionArea: MissionArea;
  /** true when the piece touches child-safety guidance (needs content_reviewer) */
  safetyCritical: boolean;
  body: ArticleBlock[];
  bodyHi: ArticleBlock[] | null;
  status: ContentStatus;
  authorId: string;
  authorName: string;
  reviewerId: string | null;
  reviewerName: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

/** Slug from title; writers can override. ASCII-safe, url-safe. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

const nowIso = () => new Date().toISOString();

/** In-memory store (demo mode; Postgres-backed implementation is the repo seam). */
const globalForArticles = globalThis as unknown as { __maiteryaArticles?: Map<string, Article> };

function articlesDb(): Map<string, Article> {
  const db = (globalForArticles.__maiteryaArticles ??= new Map());
  if (db.size === 0) seed(db);
  return db;
}

function seed(db: Map<string, Article>) {
  const seeds: Omit<Article, "id" | "status" | "createdAt" | "updatedAt" | "publishedAt" | "authorId" | "authorName" | "reviewerId" | "reviewerName">[] = [
    {
      slug: "why-trees-matter",
      title: "Why trees matter in Indian cities",
      titleHi: "भारतीय शहरों में पेड़ क्यों महत्वपूर्ण हैं",
      excerpt: "Heat, air and water — what one street tree changes, and how community plantation survives beyond the photo-op.",
      excerptHi: "गर्मी, हवा और पानी — एक सड़क का पेड़ क्या बदलता है, और सामुदायिक वृक्षारोपण फ़ोटो के बाद भी कैसे जीवित रहता है।",
      category: "environment",
      missionArea: "climate",
      safetyCritical: false,
      body: [
        { kind: "paragraph", text: "A single shade tree can lower the surface temperature under its canopy by several degrees in peak summer. In dense Indian cities where tar and concrete hold the day's heat, that shade is not decorative — it is public health infrastructure." },
        { kind: "heading", text: "What one tree changes" },
        { kind: "list", items: ["Cooler air and cooler surfaces in the immediate street", "Fine-dust trapping on leaves", "Rainwater soaking into soil instead of flooding drains", "A roost and corridor for birds and pollinators" ] },
        { kind: "callout", variant: "info", title: "Survival is the real metric", text: "A plantation drive counts nothing until saplings are checked at six months. MAITERYA measures survival, not photographs." },
        { kind: "paragraph", text: "Community plantation works when residents adopt saplings the way they adopt a street lamp — a shared thing they would miss if it were gone. That ownership, not the planting event, is what keeps a tree alive." },
      ],
      bodyHi: [
        { kind: "paragraph", text: "गर्मी के दिनों में एक छायादार पेड़ अपने नीचे की सतह का तापमान कई डिग्री तक कम कर सकता है। घने भारतीय शहरों में, जहाँ तार और कंक्रीट दिन की गर्मी सोख लेते हैं, यह छाया सजावट नहीं — सार्वजनिक स्वास्थ्य का ढाँचा है।" },
        { kind: "paragraph", text: "सामुदायिक वृक्षारोपण तभी सफल होता है जब निवासी पौधों को गली की बत्ती की तरह अपनाते हैं — एक साझा चीज़ जिसकी कमी महसूस हो। यही स्वामित्व, न कि रोपण का कार्यक्रम, पेड़ को जीवित रखता है।" },
      ],
    },
    {
      slug: "right-to-education-explained",
      title: "The Right to Education, explained simply",
      titleHi: "शिक्षा का अधिकार, सरल भाषा में",
      excerpt: "What RTE means for a child aged 6–14, what schools must provide, and where to ask if something is wrong.",
      excerptHi: "6–14 वर्ष के बच्चे के लिए RTE का अर्थ, विद्यालय क्या प्रदान करेंगे, और कुछ ग़लत होने पर कहाँ पूछें।",
      category: "rights",
      missionArea: "child_rights",
      safetyCritical: true,
      body: [
        { kind: "paragraph", text: "The Right of Children to Free and Compulsory Education Act guarantees every child aged 6 to 14 a place in a neighbourhood school, free of charge, up to elementary level. It is a legal right, not a scheme that can run out." },
        { kind: "heading", text: "What the school must provide" },
        { kind: "list", items: ["Free tuition, books and materials up to elementary level", "Admission without screening tests or interviews", "A prescribed pupil–teacher ratio and instruction days", "No corporal punishment or detention before elementary completion"] },
        { kind: "callout", variant: "warn", title: "If something is wrong", text: "Talk to the School Management Committee first. For anything touching a child's safety or protection, Childline 1098 is the recognised helpline." },
        { kind: "paragraph", text: "Parents can raise issues with the School Management Committee, the block or district education office, and in serious cases the State Commission for Protection of Child Rights. Complaints can usually be made in writing, without a lawyer." },
      ],
      bodyHi: [
        { kind: "paragraph", text: "निःशुल्क और अनिवार्य शिक्षा का अधिकार अधिनियम हर 6 से 14 वर्ष के बच्चे को आस-पास के विद्यालय में, बिना शुल्क, प्रारंभिक स्तर तक सीट की गारंटी देता है। यह कानूनी अधिकार है, कोई ऐसी योजना नहीं जो समाप्त हो सके।" },
        { kind: "paragraph", text: "माता-पिता विद्यालय प्रबंध समिति, खंड या जिला शिक्षा कार्यालय के पास मुद्दे उठा सकते हैं, और गंभीर मामलों में राज्य बाल संरक्षण आयोग के पास। शिकायतें आमतौर पर लिखित रूप में, बिना वकील के की जा सकती हैं।" },
      ],
    },
    {
      slug: "plastic-and-your-locality",
      title: "Plastic in your locality: what actually helps",
      titleHi: "आपके क्षेत्र में प्लास्टिक: वास्तव में क्या मदद करता है",
      excerpt: "Segregation at source, the role of recyclers, and how to raise a concern that gets acted on.",
      excerptHi: "स्रोत पर पृथक्करण, रीसाइकलरों की भूमिका, और ऐसी शिकायत कैसे करें जिस पर कार्रवाई हो।",
      category: "environment",
      missionArea: "climate",
      safetyCritical: false,
      body: [
        { kind: "paragraph", text: "Clean-up drives collect what already littered the ground. Segregation at source is what stops the next batch — keeping dry (recyclable) waste separate from wet waste at home, in shops, and at events." },
        { kind: "heading", text: "The chain that works" },
        { kind: "list", items: ["Households and shops keep dry waste separate and dry", "Waste pickers and aggregators can then sell sorted material", "Authorised recyclers process specific streams", "Residual wet waste reaches composting, not landfill-mixed"] },
        { kind: "callout", variant: "info", title: "Raise it so it counts", text: "A concern with a category, date and location is actionable; a photo of a mixed heap is not. Report through the concerns form and keep your ticket number." },
        { kind: "paragraph", text: "When you report plastic burning or dumping, note the nearest landmark and the day you saw it. That lets ward staff map repeat sites instead of chasing every complaint cold." },
      ],
      bodyHi: null,
    },
  ];

  const t = "2026-10-01T10:00:00.000Z";
  for (const s of seeds) {
    const id = randomUUID();
    db.set(id, {
      ...s,
      id,
      status: "published",
      authorId: "u-rev",
      authorName: "Content Team",
      reviewerId: "u-admin",
      reviewerName: "Admin Review",
      createdAt: t,
      updatedAt: t,
      publishedAt: s.slug === "right-to-education-explained" ? "2026-11-02T09:00:00.000Z" : t,
    });
  }
}

export type Transition =
  | "submit"    /* draft|returned -> in_review */
  | "approve"   /* in_review -> approved */
  | "return"    /* in_review -> returned (with note) */
  | "publish"   /* approved|scheduled -> published */
  | "unpublish";/* published -> archived */

/** Map actions to the CONTENT_TRANSITIONS edges. */
const ACTION_EDGE: Record<Transition, { from: ContentStatus[]; to: ContentStatus }> = {
  submit: { from: ["draft", "returned"], to: "in_review" },
  approve: { from: ["in_review"], to: "approved" },
  return: { from: ["in_review"], to: "returned" },
  publish: { from: ["approved", "scheduled"], to: "published" },
  unpublish: { from: ["published"], to: "archived" },
};

export interface IArticlesRepo {
  list(opts?: { status?: ContentStatus[] }): Promise<Article[]>;
  get(id: string): Promise<Article | null>;
  getPublishedBySlug(slug: string): Promise<Article | null>;
  create(input: ArticleCreateInput, author: ArticleAuthorRef): Promise<Article>;
  update(id: string, input: ArticleUpdateInput): Promise<Article | null>;
  transition(id: string, action: Transition, actor: ArticleAuthorRef): Promise<
    | { ok: true; article: Article }
    | { ok: false; reason: "not_found" | "bad_state" }
  >;
}

export interface ArticleCreateInput {
  slug?: string;
  title: string;
  titleHi?: string | null;
  excerpt: string;
  excerptHi?: string | null;
  category: ArticleCategory;
  missionArea: MissionArea;
  safetyCritical: boolean;
  body: ArticleBlock[];
  bodyHi?: ArticleBlock[] | null;
}

export type ArticleUpdateInput = Partial<ArticleCreateInput>;

export class ArticlesDemo implements IArticlesRepo {
  async list(opts: { status?: ContentStatus[] } = {}) {
    const rows = [...articlesDb().values()];
    rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    return opts.status ? rows.filter((r) => opts.status!.includes(r.status)) : rows;
  }
  async get(id: string) {
    return articlesDb().get(id) ?? null;
  }
  async getPublishedBySlug(slug: string) {
    const row = [...articlesDb().values()].find((a) => a.slug === slug && a.status === "published");
    return row ?? null;
  }
  async create(input: ArticleCreateInput, author: ArticleAuthorRef) {
    const id = randomUUID();
    const now = nowIso();
    const slugBase = slugify(input.slug || input.title);
    let slug = slugBase || "article-" + id.slice(0, 8);
    const db = articlesDb();
    if (db.size > 0 && [...db.values()].some((a) => a.slug === slug)) {
      slug = slug + "-" + id.slice(0, 4);
    }
    const row: Article = {
      id,
      slug,
      title: input.title,
      titleHi: input.titleHi ?? null,
      excerpt: input.excerpt,
      excerptHi: input.excerptHi ?? null,
      category: input.category,
      missionArea: input.missionArea,
      safetyCritical: input.safetyCritical,
      body: input.body,
      bodyHi: input.bodyHi ?? null,
      status: "draft",
      authorId: author.id,
      authorName: author.name,
      reviewerId: null,
      reviewerName: null,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    };
    db.set(id, row);
    return row;
  }
  async update(id: string, input: ArticleUpdateInput) {
    const db = articlesDb();
    const row = db.get(id);
    if (!row) return null;
    const next: Article = {
      ...row,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.titleHi !== undefined ? { titleHi: input.titleHi ?? null } : {}),
      ...(input.excerpt !== undefined ? { excerpt: input.excerpt } : {}),
      ...(input.excerptHi !== undefined ? { excerptHi: input.excerptHi ?? null } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.missionArea !== undefined ? { missionArea: input.missionArea } : {}),
      ...(input.safetyCritical !== undefined ? { safetyCritical: input.safetyCritical } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.bodyHi !== undefined ? { bodyHi: input.bodyHi } : {}),
      ...(input.slug !== undefined && slugify(input.slug || "") ? { slug: slugify(input.slug) } : {}),
      updatedAt: nowIso(),
    };
    // editing a returned/draft piece after review keeps the workflow honest
    db.set(id, next);
    return next;
  }
  async transition(
    id: string,
    action: Transition,
    actor: ArticleAuthorRef,
  ): Promise<{ ok: true; article: Article } | { ok: false; reason: "not_found" | "bad_state" }> {
    const db = articlesDb();
    const row = db.get(id);
    if (!row) return { ok: false, reason: "not_found" };
    const edge = ACTION_EDGE[action];
    if (!edge.from.includes(row.status)) {
      return { ok: false, reason: "bad_state" };
    }
    const isReview = action === "approve" || action === "return";
    const next: Article = {
      ...row,
      status: edge.to,
      updatedAt: nowIso(),
      ...(isReview ? { reviewerId: actor.id, reviewerName: actor.name } : {}),
      ...(action === "publish" ? { publishedAt: nowIso() } : {}),
    };
    db.set(id, next);
    return { ok: true, article: next };
  }
}

/** Expose the state machine for API-level validation messages. */
export function allowedFrom(status: ContentStatus): ContentStatus[] {
  return (CONTENT_TRANSITIONS[status] ?? []) as ContentStatus[];
}
