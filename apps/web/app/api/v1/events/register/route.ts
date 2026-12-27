import { NextResponse } from "next/server";
import { z } from "zod";
import { repos } from "@core/repos/demo";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const registerSchema = z.object({ slug: z.string().min(1).max(120) });

/** POST /api/v1/events/register — session-gated, capacity + duplicate enforced in repo (FR-EVT-002/003). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required to register.", details: [] } },
      { status: 401 },
    );
  }

  const parsed = await parseBody(req, registerSchema);
  if ("response" in parsed) return parsed.response;

  const event = (await repos().content.listUpcomingEvents()).find((e) => e.slug === parsed.data.slug);
  if (!event) return notFound("Event not found or registration closed.", parsed.requestId);

  try {
    const result = await repos().eventRegistrations.register(user.id, event);
    if (!result.ok) {
      const message =
        result.reason === "duplicate"
          ? "You are already registered for this event."
          : "This event is at capacity.";
      return NextResponse.json(
        { error: { code: result.reason === "duplicate" ? "DUPLICATE" : "AT_CAPACITY", message, details: [] } },
        { status: 409 },
      );
    }
    return ok({ registrationId: result.registration.id, eventSlug: event.slug }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

/** GET /api/v1/events/register — the caller's own registrations (no one else's). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Login required.", details: [] } },
      { status: 401 },
    );
  }
  const rows = await repos().eventRegistrations.listForUser(user.id);
  return ok({ registrations: rows });
}
