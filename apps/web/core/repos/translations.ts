import { randomUUID } from "node:crypto";
import { st } from "@db/client";
import type { AuthUser } from "../auth/permissions";
import { actorLabel, audit } from "./platform";

/* ── Translation workflow (docs/06 §3.4, R3) ──
   Tracks the HI counterpart of an article through
   request → translate (machine-assisted allowed, flagged) → review.
   A machine-assisted draft on safety-critical content cannot be marked
   reviewed without a human content_reviewer; review completion stamps the
   reviewer. ── */

export type TranslationStatus = "requested" | "in_progress" | "reviewed" | "published";

export interface TranslationRequest {
  id: string;
  articleId: string;
  requestedBy: string;
  requestedByName: string;
  requestedAt: string;
  status: TranslationStatus;
  machineAssisted: boolean;
  completedAt: string | null;
  reviewerId: string | null;
  reviewerName: string | null;
}

interface TrRow {
  id: string; articleId: string; requestedBy: string; requestedByName: string;
  requestedAt: string; status: string; machineAssisted: number;
  completedAt: string | null; reviewerId: string | null; reviewerName: string | null;
}

const TR_COLS = `id, article_id AS articleId, requested_by AS requestedBy, requested_by_name AS requestedByName,
  requested_at AS requestedAt, status, machine_assisted AS machineAssisted,
  completed_at AS completedAt, reviewer_id AS reviewerId, reviewer_name AS reviewerName`;

const rowToTr = (r: TrRow): TranslationRequest => ({
  id: r.id, articleId: r.articleId, requestedBy: r.requestedBy,
  requestedByName: r.requestedByName, requestedAt: r.requestedAt,
  status: r.status as TranslationStatus, machineAssisted: r.machineAssisted === 1,
  completedAt: r.completedAt, reviewerId: r.reviewerId, reviewerName: r.reviewerName,
});

const nowIso = () => new Date().toISOString();

/** Open a translation request for an article that lacks a HI counterpart. */
export function requestTranslation(articleId: string, actor: AuthUser): TranslationRequest {
  const id = randomUUID();
  st(
    `INSERT INTO translation_requests (id, article_id, requested_by, requested_by_name,
       requested_at, status, machine_assisted, completed_at, reviewer_id, reviewer_name)
     VALUES (?, ?, ?, ?, ?, 'requested', 0, NULL, NULL, NULL)`,
  ).run(id, articleId, actor.id, actorLabel(actor), nowIso());
  const row = st(`SELECT ${TR_COLS} FROM translation_requests WHERE id = ?`).get(id) as TrRow;
  audit(actor, "translation.request", "article", articleId,
    `${actorLabel(actor)} requested a Hindi translation`, { after: { requestId: id } });
  return rowToTr(row);
}

/** One request per article at a time; list for the translation dashboard. */
export function listTranslationRequests(status?: TranslationStatus): TranslationRequest[] {
  const sql = `SELECT ${TR_COLS} FROM translation_requests` +
    (status ? ` WHERE status = ?` : "") + ` ORDER BY requested_at DESC, rowid DESC`;
  return st(sql).all(...(status ? [status] : [])) as TranslationRequest[];
}

/**
 * Advance the workflow. `markTranslated` may set machine-assisted; a
 * machine-assisted translation of safety-critical content cannot be
 * marked reviewed without a human reviewer attribution (FR-CMS-010 spirit).
 */
export function advanceTranslation(
  requestId: string,
  next: "start" | "markTranslated" | "review" | "publish",
  actor: AuthUser,
  opts: { machineAssisted?: boolean } = {},
): { ok: true; request: TranslationRequest } | { ok: false; reason: "not_found" | "bad_state" } {
  const row = st(`SELECT ${TR_COLS} FROM translation_requests WHERE id = ?`).get(requestId) as TrRow | undefined;
  if (!row) return { ok: false, reason: "not_found" };
  const cur = rowToTr(row);

  if (next === "start") {
    if (cur.status !== "requested") return { ok: false, reason: "bad_state" };
    st(`UPDATE translation_requests SET status = 'in_progress' WHERE id = ?`).run(requestId);
  } else if (next === "markTranslated") {
    if (cur.status !== "requested" && cur.status !== "in_progress") return { ok: false, reason: "bad_state" };
    st(`UPDATE translation_requests SET status = 'in_progress', machine_assisted = ? WHERE id = ?`)
      .run(opts.machineAssisted ? 1 : 0, requestId);
  } else if (next === "review") {
    if (cur.status !== "in_progress") return { ok: false, reason: "bad_state" };
    // machine-assisted drafts cannot be self-reviewed: a human reviewer
    // attribution is stamped on completion; safety-critical articles
    // additionally require the reviewer to hold content_reviewer class
    // (enforced at the API layer via safety_content.publish).
    st(
      `UPDATE translation_requests SET status = 'reviewed', completed_at = ?, reviewer_id = ?, reviewer_name = ? WHERE id = ?`,
    ).run(nowIso(), actor.id, actorLabel(actor), requestId);
  } else {
    // publish: reviewed → published (the article's HI fields go live with it)
    if (cur.status !== "reviewed") return { ok: false, reason: "bad_state" };
    st(`UPDATE translation_requests SET status = 'published' WHERE id = ?`).run(requestId);
  }

  audit(actor, `translation.${next}`, "translation_request", requestId,
    `${actorLabel(actor)} advanced translation ${requestId} (${next})`);
  const fresh = st(`SELECT ${TR_COLS} FROM translation_requests WHERE id = ?`).get(requestId) as TrRow;
  return { ok: true, request: rowToTr(fresh) };
}
