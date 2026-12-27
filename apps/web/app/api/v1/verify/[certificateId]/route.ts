import { verifyCertificate } from "@core/repos/certificates";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/verify/:certificateId — public certificate verification
 * (docs/12 §2.4, docs/06 §5.5). No auth: third parties (colleges,
 * employers) confirm authenticity without contacting the NGO.
 * Revoked certificates are returned with their revoked state visible.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ certificateId: string }> },
) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { certificateId } = await params;
  const cert = verifyCertificate(certificateId.trim().toUpperCase());
  if (!cert) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "No certificate exists with that ID.", details: [] } },
      { status: 404 },
    );
  }
  return ok({ certificate: cert });
}
