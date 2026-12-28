import { NextResponse } from "next/server";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { donationForUser, receiptForDonation } from "@core/repos/finance";
import { receiptPdf } from "@core/repos/receipt-pdf";

export const dynamic = "force-dynamic";

/** GET /api/v1/users/me/donations/:id/receipt — the donor's own receipt PDF.
 *  Receipts render in-process (docs/12 §4); voided receipts still render with
 *  the VOID marker (append-only ledger, docs/15 §5). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Sign in to download your receipt.", details: [] } }, { status: 403 });
  }
  const { id } = await params;
  const donation = donationForUser(user.id, id);
  if (!donation) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Donation not found.", details: [] } }, { status: 404 });
  }
  const receipt = receiptForDonation(donation.id);
  if (!receipt) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "No receipt for this donation.", details: [] } }, { status: 404 });
  }
  const pdf = receiptPdf(receipt, donation);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receipt.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
