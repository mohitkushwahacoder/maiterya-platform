import { randomUUID } from "node:crypto";
import { st } from "@db/client";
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

interface ArticleRow {
  id: string; slug: string; title: string; titleHi: string | null; excerpt: string;
  excerptHi: string | null; category: string; missionArea: string; safetyCritical: number;
  body: string; bodyHi: string | null; status: string; authorId: string; authorName: string;
  reviewerId: string | null; reviewerName: string | null; createdAt: string;
  updatedAt: string; publishedAt: string | null;
}

const ART_COLS = `id, slug, title, title_hi AS titleHi, excerpt, excerpt_hi AS excerptHi, category,
  mission_area AS missionArea, safety_critical AS safetyCritical, body, body_hi AS bodyHi, status, author_id AS authorId,
  author_name AS authorName, reviewer_id AS reviewerId, reviewer_name AS reviewerName,
  created_at AS createdAt, updated_at AS updatedAt, published_at AS publishedAt`;

// mapper reads the SELECT aliases (camelCase) — the old snake_case reads
// silently produced undefined fields (found while wiring R5 scope enforcement)
const rowToArticle = (r: ArticleRow): Article => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  titleHi: r.titleHi,
  excerpt: r.excerpt,
  excerptHi: r.excerptHi,
  category: r.category as ArticleCategory,
  missionArea: r.missionArea as MissionArea,
  safetyCritical: r.safetyCritical === 1,
  body: JSON.parse(r.body) as ArticleBlock[],
  bodyHi: r.bodyHi ? (JSON.parse(r.bodyHi) as ArticleBlock[]) : null,
  status: r.status as ContentStatus,
  authorId: r.authorId,
  authorName: r.authorName,
  reviewerId: r.reviewerId,
  reviewerName: r.reviewerName,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
  publishedAt: r.publishedAt,
});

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

/** SQLite store (interim platform store, ADR-003 amendment; Postgres later at the same seam). */
export class ArticlesRepo implements IArticlesRepo {
  async list(opts: { status?: ContentStatus[] } = {}) {
    const rows = (st(`SELECT ${ART_COLS} FROM articles ORDER BY updated_at DESC, rowid DESC`).all() as ArticleRow[])
      .map(rowToArticle);
    return opts.status ? rows.filter((r) => opts.status!.includes(r.status)) : rows;
  }
  async get(id: string) {
    const row = st(`SELECT ${ART_COLS} FROM articles WHERE id = ?`).get(id) as ArticleRow | undefined;
    return row ? rowToArticle(row) : null;
  }
  private fetch(id: string): Article {
    const row = st(`SELECT ${ART_COLS} FROM articles WHERE id = ?`).get(id) as ArticleRow;
    return rowToArticle(row);
  }
  async getPublishedBySlug(slug: string) {
    const row = st(`SELECT ${ART_COLS} FROM articles WHERE slug = ? AND status = 'published'`).get(slug) as ArticleRow | undefined;
    return row ? rowToArticle(row) : null;
  }
  async create(input: ArticleCreateInput, author: ArticleAuthorRef) {
    const id = randomUUID();
    const now = nowIso();
    const slugBase = slugify(input.slug || input.title);
    let slug = slugBase || "article-" + id.slice(0, 8);
    const clash = st(`SELECT id FROM articles WHERE slug = ?`).get(slug);
    if (clash) slug = slug + "-" + id.slice(0, 4);
    st(
      `INSERT INTO articles (id, slug, title, title_hi, excerpt, excerpt_hi, category, mission_area,
         safety_critical, body, body_hi, status, author_id, author_name, reviewer_id, reviewer_name,
         created_at, updated_at, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, NULL, NULL, ?, ?, NULL)`,
    ).run(
      id, slug, input.title, input.titleHi ?? null, input.excerpt, input.excerptHi ?? null,
      input.category, input.missionArea, input.safetyCritical ? 1 : 0,
      JSON.stringify(input.body), input.bodyHi ? JSON.stringify(input.bodyHi) : null,
      author.id, author.name, now, now,
    );
    return this.fetch(id);
  }
  async update(id: string, input: ArticleUpdateInput) {
    const row = st(`SELECT ${ART_COLS} FROM articles WHERE id = ?`).get(id) as ArticleRow | undefined;
    if (!row) return null;
    const current = rowToArticle(row);
    const next: Article = {
      ...current,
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
    st(
      `UPDATE articles SET slug = ?, title = ?, title_hi = ?, excerpt = ?, excerpt_hi = ?, category = ?,
         mission_area = ?, safety_critical = ?, body = ?, body_hi = ?, updated_at = ? WHERE id = ?`,
    ).run(
      next.slug, next.title, next.titleHi, next.excerpt, next.excerptHi, next.category,
      next.missionArea, next.safetyCritical ? 1 : 0, JSON.stringify(next.body),
      next.bodyHi ? JSON.stringify(next.bodyHi) : null, next.updatedAt, id,
    );
    // editing a returned/draft piece after review keeps the workflow honest
    return this.fetch(id);
  }
  async transition(
    id: string,
    action: Transition,
    actor: ArticleAuthorRef,
  ): Promise<{ ok: true; article: Article } | { ok: false; reason: "not_found" | "bad_state" }> {
    const row = st(`SELECT ${ART_COLS} FROM articles WHERE id = ?`).get(id) as ArticleRow | undefined;
    if (!row) return { ok: false, reason: "not_found" };
    const current = rowToArticle(row);
    const edge = ACTION_EDGE[action];
    if (!edge.from.includes(current.status)) {
      return { ok: false, reason: "bad_state" };
    }
    const isReview = action === "approve" || action === "return";
    const now = nowIso();
    if (isReview) {
      st(`UPDATE articles SET status = ?, updated_at = ?, reviewer_id = ?, reviewer_name = ? WHERE id = ?`)
        .run(edge.to, now, actor.id, actor.name, id);
    } else if (action === "publish") {
      st(`UPDATE articles SET status = ?, updated_at = ?, published_at = ? WHERE id = ?`).run(edge.to, now, now, id);
    } else {
      st(`UPDATE articles SET status = ?, updated_at = ? WHERE id = ?`).run(edge.to, now, id);
    }
    return { ok: true, article: this.fetch(id) };
  }
}

/** Alias kept so existing imports (`ArticlesDemo`) keep working through the swap. */
export const ArticlesDemo = ArticlesRepo;

/** Expose the state machine for API-level validation messages. */
export function allowedFrom(status: ContentStatus): ContentStatus[] {
  return (CONTENT_TRANSITIONS[status] ?? []) as ContentStatus[];
}
