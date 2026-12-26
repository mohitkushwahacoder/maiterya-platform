import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Use" };

export default function TermsPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Terms of use</h1>
        <p className="text-small">Version v1 · Last updated 26 December 2026</p>

        <h2>Use of this site</h2>
        <p>
          Content is provided for information about MAITERYA&apos;s work. Material produced by us
          may be reused for non-commercial educational purposes with attribution, unless marked
          otherwise.
        </p>

        <h2>Not an emergency service</h2>
        <p>
          This website is not an emergency service or a reporting channel for offences. For
          emergencies, call 112; for child help, 1098.
        </p>

        <h2>Accounts and conduct</h2>
        <p>
          Accounts are for operational participation — volunteers, donors and staff. Users must
          follow our code of conduct; accounts can be suspended for violations, immediately where a
          safeguarding concern exists.
        </p>

        <h2>Accuracy</h2>
        <p>
          Impact figures shown are verified observations as of their stated period. Registration and
          exemption statements are published only from verified records.
        </p>
      </div>
    </section>
  );
}
