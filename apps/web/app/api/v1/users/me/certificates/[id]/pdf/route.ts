import { NextResponse } from "next/server";
import { verifyCertificate } from "@core/repos/certificates";
import { certificatePdf } from "@core/repos/certificate-pdf";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/users/me/certificates/[id]/pdf — render the certificate PDF
 * (docs/06 §5.5, docs/12 §4 "Certificate PDF | PDF lib in-process").
 * The holder can download their own; anyone else is refused. Revoked
 * certificates still render, clearly marked as revoked.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Sign in to download your certificate.", details: [] } },
      { status: 401 },
    );
  }
  const { id } = await params;
  const cert = verifyCertificate(decodeURIComponent(id).trim().toUpperCase());
  if (!cert) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "No certificate exists with that ID.", details: [] } },
      { status: 404 },
    );
  }
  if (cert.userId !== user.id) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Certificates can only be downloaded by their holder.", details: [] } },
      { status: 403 },
    );
  }

  const bytes = certificatePdf(cert);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${cert.id}.pdf"`,
      "Content-Length": String(bytes.length),
    },
  });
}
