import { NextResponse } from "next/server";
import { programUpdateSchema, programTransitionSchema } from "@core/validation/schemas";
import { updateProgram, transitionProgram, getProgram } from "@core/repos/programs";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest, serverError } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** PATCH /api/v1/programs/[id] — edit program details (project.create class). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user || !can(user, "project.create")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const { id } = await params;
  const parsed = await parseBody(req, programUpdateSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const row = updateProgram(user, id, parsed.data);
    if (!row) return notFound("Program not found.", parsed.requestId);
    return ok({ program: row }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

/** POST /api/v1/programs/[id] — lifecycle transition (state machine + publish capability). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user || !can(user, "project.create")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const { id } = await params;
  const parsed = await parseBody(req, programTransitionSchema);
  if ("response" in parsed) return parsed.response;
  const row = transitionProgram(user, id, parsed.data.to);
  if (!row) return notFound("Program not found.", parsed.requestId);
  if ("error" in row) {
    return badRequest(
      row.error === "illegal"
        ? "That status change is not allowed (state machine or permission)."
        : "Transition failed.",
      parsed.requestId,
    );
  }
  return ok({ program: row }, parsed.requestId);
}
