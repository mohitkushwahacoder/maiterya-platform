import { NextResponse } from "next/server";
import {
  requestTranslation, listTranslationRequests, advanceTranslation,
} from "@core/repos/translations";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/translations?status= — translation dashboard list. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "content.draft")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const status = new URL(req.url).searchParams.get("status");
  return ok({ requests: listTranslationRequests(status as never || undefined) });
}

/** POST /api/v1/admin/translations — request a translation for an article. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "content.draft")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const body = await req.json().catch(() => null) as { articleId?: string } | null;
  const articleId = body?.articleId?.trim();
  if (!articleId) return badRequest("articleId is required.");

  const request = requestTranslation(articleId, user);
  return ok({ request });
}

/** PUT /api/v1/admin/translations?id=&action=start|markTranslated|review|publish */
export async function PUT(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const action = url.searchParams.get("action");
  if (!id || !action) return badRequest("Request id and action are required.");

  const body = await req.json().catch(() => ({})) as { machineAssisted?: boolean };
  const result = advanceTranslation(id, action as never, user, {
    machineAssisted: Boolean(body.machineAssisted),
  });
  if (!result.ok) {
    return result.reason === "not_found"
      ? notFound("Translation request not found.")
      : badRequest(`Cannot ${action} a translation request in its current state.`);
  }
  return ok({ request: result.request });
}
