import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

/** Offline fallback (served by the service worker when navigation fails).
 * Field capture keeps working: the new-report form and the outbox live in
 * the page, not the API — queued reports submit on reconnect. */
export default function OfflinePage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>You are offline</h1>
        <p>
          This page needs a connection, but field reporting does not: reports you file while
          offline are saved on this device and submit automatically when the network returns.
        </p>
        <p>
          <Link href="/app/field-reports/new" className="btn btn-primary btn-sm">
            File a field report (works offline)
          </Link>{" "}
          <Link href="/" className="text-link">
            Try the home page again
          </Link>
        </p>
        <p className="help-text">
          Evidence file uploads need a connection — attach them once you are back online.
        </p>
      </div>
    </section>
  );
}
