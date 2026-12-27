import { NextResponse } from "next/server";
import { articleUpdateSchema, articleTransitionSchema } from "@core/validation/schemas";
import { ArticlesDemo, allowedFrom } from "@core/repos/articles";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError, notFound, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

/**
 * GET /api/v1/admin/articles/[id] — full article for the editor.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "content.draft")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }
  const { id } = await params;
  const article = await articles.get(id);
  if (!article) return notFound("Article not found.");
  return ok({ article });
}

/**
 * PATCH /api/v1/admin/articles/[id] — save edits to a draft/returned piece.
 * Editing published work requires content.draft on an admin/reviewer (forced
 * back to draft in production; here we block to keep the workflow honest).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "content.draft")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }
  const { id } = await params;
  const existing = await articles.get(id);
  if (!existing) return notFound("Article not found.");
  if (!["draft", "returned"].includes(existing.status)) {
    return badRequest(
      `Only drafts and returned articles can be edited (this one is ${existing.status}).`,
    );
  }

  const parsed = await parseBody(req, articleUpdateSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const article = await articles.update(id, {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.slug !== undefined && parsed.data.slug !== "" ? { slug: parsed.data.slug } : {}),
      ...(parsed.data.titleHi !== undefined ? { titleHi: parsed.data.titleHi || null } : {}),
      ...(parsed.data.excerpt !== undefined ? { excerpt: parsed.data.excerpt } : {}),
      ...(parsed.data.excerptHi !== undefined ? { excerptHi: parsed.data.excerptHi || null } : {}),
      ...(parsed.data.category !== undefined ? { category: parsed.data.category } : {}),
      ...(parsed.data.missionArea !== undefined ? { missionArea: parsed.data.missionArea } : {}),
      ...(parsed.data.safetyCritical !== undefined ? { safetyCritical: parsed.data.safetyCritical } : {}),
      ...(parsed.data.body !== undefined ? { body: parsed.data.body } : {}),
      ...(parsed.data.bodyHi !== undefined ? { bodyHi: parsed.data.bodyHi ?? null } : {}),
    });
    if (!article) return notFound("Article not found.");
    return ok({ article }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

/**
 * POST /api/v1/admin/articles/[id] — workflow transition (submit/approve/return/publish/unpublish).
 * submit: content.draft · approve: content_reviewer (safety-critical) else content.publish ·
 * publish: content.publish · return: content.publish-class reviewers.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }
  const { id } = await params;
  const existing = await articles.get(id);
  if (!existing) return notFound("Article not found.");

  const parsed = await parseBody(req, articleTransitionSchema);
  if ("response" in parsed) return parsed.response;
  const { action } = parsed.data;

  // capability check per action
  const needed =
    action === "submit" ? "content.draft"
    : action === "approve" ? (existing.safetyCritical ? "safety_content.publish" : "content.publish")
    : action === "return" ? "content.publish"
    : action === "publish" ? "content.publish"
    : "content.publish"; // unpublish treated as a publish-class decision
  if (!can(user, needed)) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: `Your roles cannot ${action} this article.`, details: [] } },
      { status: 403 },
    );
  }
  // safety-critical approval restricted to content_reviewer/super_admin explicitly
  if (action === "approve" && existing.safetyCritical && !user.roles.includes("content_reviewer") && !user.roles.includes("super_admin")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Safety-critical articles require a content reviewer.", details: [] } },
      { status: 403 },
    );
  }

  const who = { id: user.id, name: user.roles.includes("admin") ? "Admin" : "Staff" };
  try {
    const result = await articles.transition(id, action, who);
    if (!result.ok) {
      const reason =
        result.reason === "not_found"
          ? notFound("Article not found.")
          : badRequest(
              `Cannot ${action} an article that is ${existing.status} (allowed next states: ${allowedFrom(existing.status).join(", ") || "none"}).`,
            );
      return reason;
    }
    return ok({ article: result.article }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}
