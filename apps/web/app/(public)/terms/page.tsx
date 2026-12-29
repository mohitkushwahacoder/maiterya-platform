import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Use" };

/* ── Final launch wording (docs/22 DPDP/legal review): donation terms
   linkage, data notice cross-reference, governing law, account security
   responsibility. ── */
export default function TermsPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Terms of use</h1>
        <p className="text-small">Version v1.1 · Last updated 28 December 2026</p>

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

        <h2>Personal data</h2>
        <p>
          Use of this site is governed by our <a href="/privacy">privacy notice</a>, which
          explains what we collect, why, how long we keep it, and the rights you have over it.
        </p>

        <h2>Accounts and conduct</h2>
        <p>
          Accounts are for operational participation — volunteers, donors and staff. You are
          responsible for keeping your credentials secure; staff accounts require multi-factor
          authentication. Users must follow our volunteer code of conduct; accounts can be
          suspended for violations, immediately where a safeguarding concern exists.
        </p>

        <h2>Donations</h2>
        <p>
          Where the donation facility is enabled, donations are processed under the published{" "}
          <a href="/refund-policy">refund policy</a>, and tax-deductibility statements appear on
          receipts only from validly recorded registrations. Donation processing may be paused or
          discontinued at any time for legal or operational reasons; completed donations and
          receipts are unaffected.
        </p>

        <h2>Accuracy</h2>
        <p>
          Impact figures shown are verified observations as of their stated period. Registration
          and exemption statements are published only from verified records.
        </p>

        <h2>Governing law</h2>
        <p>These terms are governed by the laws of India, with exclusive jurisdiction in India.</p>

        <p className="text-small">
          हिन्दी में ये शर्तें <a href="/hi/terms" hrefLang="hi">उपयोग की शर्तें</a> पर उपलब्ध हैं।
        </p>
      </div>
    </section>
  );
}
