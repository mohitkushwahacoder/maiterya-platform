import { NextResponse } from "next/server";
import { articleCreateSchema } from "@core/validation/schemas";
import { ArticlesDemo, type Article, type ContentStatus } from "@core/repos/articles";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

/** Strip body payloads from list responses (list stays light). */
function summarise(a: Article) {
  return {
    id: a.id, slug: a.slug, title: a.title, titleHi: a.titleHi,
    excerpt: a.excerpt, category: a.category, missionArea: a.missionArea,
    safetyCritical: a.safetyCritical, status: a.status,
    authorName: a.authorName, reviewerName: a.reviewerName,
    updatedAt: a.updatedAt, publishedAt: a.publishedAt,
    blockCount: a.body.length,
  };
}

/**
 * GET /api/v1/admin/articles — article list for the CMS dashboard.
 * Requires content.draft (any content-role user can see the list).
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "content.draft")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const rows = await articles.list(
    status ? { status: [status] as ContentStatus[] } : undefined,
  );
  return ok({ articles: rows.map(summarise) });
}

/** POST /api/v1/admin/articles — create a draft (content.draft capability). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "content.draft")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }

  const parsed = await parseBody(req, articleCreateSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const article = await articles.create(
      {
        title: parsed.data.title,
        slug: parsed.data.slug || undefined,
        titleHi: parsed.data.titleHi || null,
        excerpt: parsed.data.excerpt,
        excerptHi: parsed.data.excerptHi || null,
        category: parsed.data.category,
        missionArea: parsed.data.missionArea,
        safetyCritical: parsed.data.safetyCritical ?? false,
        body: parsed.data.body,
        bodyHi: parsed.data.bodyHi ?? null,
      },
      { id: user.id, name: displayName(user) },
    );
    return ok({ article }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

/** Best-effort display name for audit fields (demo users carry no name). */
function displayName(user: { id: string; roles: string[] }) {
  if (user.roles.includes("admin")) return "Admin";
  if (user.roles.includes("content_reviewer")) return "Content Reviewer";
  if (user.roles.includes("content_editor")) return "Content Editor";
  if (user.roles.includes("programme_manager")) return "Programme Manager";
  return "Staff";
}
