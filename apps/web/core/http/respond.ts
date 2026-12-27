import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

/* ── API helpers: request-id envelope + validation errors (docs/12 §3) ── */

export function reqId(): string {
  return randomUUID().slice(0, 8);
}

export function ok(data: Record<string, unknown> = {}, requestId?: string) {
  return NextResponse.json({ ...data, ...(requestId ? { requestId } : {}) });
}

export function badRequest(message: string, requestId?: string) {
  return NextResponse.json(
    { error: { code: "VALIDATION_ERROR", message, ...(requestId ? { requestId } : {}), details: [] } },
    { status: 400 },
  );
}

export function notFound(message = "Not found.", requestId?: string) {
  return NextResponse.json(
    { error: { code: "NOT_FOUND", message, ...(requestId ? { requestId } : {}), details: [] } },
    { status: 404 },
  );
}

export function serverError(requestId?: string) {
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong.", ...(requestId ? { requestId } : {}), details: [] } },
    { status: 500 },
  );
}

/** Parse and validate a JSON body with a Zod schema; returns either data or a 400 response. */
export async function parseBody<S>(
  req: Request,
  schema: { safeParse: (input: unknown) => { success: true; data: S } | { success: false; error: { issues: { message: string; path: (string | number | symbol)[] }[] } } },
): Promise<{ data: S; requestId: string } | { response: NextResponse }> {
  const requestId = reqId();
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { response: badRequest("Invalid JSON body.", requestId) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    // writer-friendly wording: map zod length jargon to plain guidance
    const rawMsg = first?.message ?? "Invalid input.";
    const field = first?.path?.length ? String(first.path[0]) : "field";
    const plain = /Too big.*string/.test(rawMsg)
      ? `Too long — the ${field} allows ${rawMsg.match(/<=\s*\d+/)?.[0]?.replace(/<=\s*/, "up to ") ?? "fewer"} characters.`
      : rawMsg;
    const where = first?.path?.length ? ` (at ${field})` : "";
    return { response: badRequest(plain + where, requestId) };
  }
  return { data: parsed.data, requestId };
}
