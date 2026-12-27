import { NextResponse } from "next/server";
import {
  listIndicators, createIndicator, newIndicatorVersion, audit,
} from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

import { z } from "zod";
const schema = z.object({
  key: z.string().trim().regex(/^[a-z0-9_]+$/).min(3).max(40),
  nameEn: z.string().trim().min(3).max(120),
  nameHi: z.string().trim().min(3).max(160),
  unit: z.string().trim().min(1).max(40),
  indicatorType: z.enum(["output", "outcome"]),
  definition: z.string().trim().min(10).max(1000),
});
const indicatorSchema = schema;

const versionSchema = z.object({
  definition: z.string().trim().min(10).max(1000),
});

function forbidden() {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
    { status: 403 },
  );
}

/** GET /api/v1/admin/indicators — registry (any staff). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) return forbidden();
  return ok({ indicators: listIndicators() });
}

/** POST /api/v1/admin/indicators — create (impact.observation.submit class). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "impact.observation.submit")) return forbidden();

  const parsed = await parseBody(req, indicatorSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const rec = createIndicator(parsed.data);
    audit(user, "indicator.create", "indicator", rec.id, `created indicator ${rec.key} v${rec.version}`);
    return ok({ indicator: rec }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

/** PATCH /api/v1/admin/indicators?id= — new versioned definition. */
export async function PATCH(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "impact.observation.submit")) return forbidden();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return notFound("Indicator id required.");

  const parsed = await parseBody(req, versionSchema);
  if ("response" in parsed) return parsed.response;

  const rec = newIndicatorVersion(id, parsed.data.definition);
  if (!rec) return notFound("Indicator not found.");
  audit(user, "indicator.version", "indicator", id, `definition updated to v${rec.version}`);
  return ok({ indicator: rec }, parsed.requestId);
}
