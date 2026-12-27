import { verifyCertificate } from "@core/repos/certificates";
import Link from "next/link";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  { params }: { params: Promise<{ certificateId: string }> },
): Promise<Metadata> {
  const { certificateId } = await params;
  return {
    title: `Certificate ${certificateId} — verification`,
    description:
      "Public verification of a MAITERYA participation certificate: authenticity, activity and hours.",
  };
}

/**
 * /verify/:certificateId — public certificate verification (docs/08 §2,
 * docs/06 §5.5). Third parties confirm authenticity without contacting
 * the NGO. Revoked certificates say so, with the reason and date.
 */
export default async function VerifyCertificatePage(
  { params }: { params: Promise<{ certificateId: string }> },
) {
  const { certificateId } = await params;
  const cert = verifyCertificate(decodeURIComponent(certificateId).trim().toUpperCase());

  if (!cert) {
    return (
      <section className="section">
        <div className="container">
          <h1>Certificate verification</h1>
          <div className="card">
            <h2>No certificate found</h2>
            <p>
              We could not find a certificate numbered <strong>{certificateId}</strong>.
              Check the ID as printed on the certificate (format MAI-YYYY-NNNNNN), or
              ask the certificate holder to send the exact ID.
            </p>
            <p>
              <Link href="/">Back to the home page</Link>
            </p>
          </div>
        </div>
      </section>
    );
  }

  const revoked = cert.revokedAt !== null;

  return (
    <section className="section">
      <div className="container">
        <h1>Certificate verification</h1>

        <div className="card certificate-card">
          <p className="certificate-org">MAITERYA</p>
          <p className="certificate-kind">Participation certificate</p>

          {revoked ? (
            <>
              <p className="certificate-status certificate-status-revoked">
                ✗ This certificate was revoked on {new Date(cert.revokedAt!).toLocaleDateString("en-IN")}
              </p>
              {cert.revokedReason ? (
                <p className="certificate-reason">Reason: {cert.revokedReason}</p>
              ) : null}
            </>
          ) : (
            <p className="certificate-status certificate-status-valid">
              ✓ Valid and verifiable
            </p>
          )}

          <dl className="certificate-facts">
            <div>
              <dt>Certificate ID</dt>
              <dd className="certificate-id">{cert.id}</dd>
            </div>
            <div>
              <dt>Issued to</dt>
              <dd>{cert.userName}</dd>
            </div>
            <div>
              <dt>Activity</dt>
              <dd>{cert.activityType.replace(/_/g, " ")}</dd>
            </div>
            <div>
              <dt>Activity date</dt>
              <dd>{new Date(cert.activityDate).toLocaleDateString("en-IN")}</dd>
            </div>
            <div>
              <dt>Verified participation</dt>
              <dd>{cert.hours} volunteer hours</dd>
            </div>
            <div>
              <dt>Project</dt>
              <dd>{cert.projectId}</dd>
            </div>
            <div>
              <dt>Issued on</dt>
              <dd>{new Date(cert.issuedAt).toLocaleDateString("en-IN")}</dd>
            </div>
            <div>
              <dt>Issued by</dt>
              <dd>{cert.issuedByName}</dd>
            </div>
            <div>
              <dt>Basis</dt>
              <dd>Approved field report {cert.fieldReportId.slice(0, 8)}</dd>
            </div>
            <div>
              <dt>Sequence</dt>
              <dd>#{cert.seq}</dd>
            </div>
          </dl>

          <p className="certificate-note">
            This certificate was issued automatically when the field report for the activity
            was approved. Hours are derived from the approved report, not self-reported.
          </p>
        </div>

        <p>
          <Link href="/impact">See MAITERYA&apos;s verified impact →</Link>
        </p>
      </div>
    </section>
  );
}
