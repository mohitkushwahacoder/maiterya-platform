import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Notice" };

/* ── DPDP-ready privacy notice (docs/13 §4, docs/22 wording review):
   notice content per s.5 + s.6 consent mechanics, s.9 children's posture,
   s.8 security, s.7 breach duty (commences 13 May 2027), retention from
   docs/11 §6. Versioned; consent version recorded at submit time. ── */
export default function PrivacyPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Privacy notice</h1>
        <p className="text-small">Version v1.1 · Last updated 28 December 2026</p>

        <h2>Who we are</h2>
        <p>
          MAITERYA, a registered non-governmental organisation working on climate action and child
          rights in India, is the data fiduciary for this website. You can reach us through the{" "}
          <a href="/contact">contact page</a>; privacy questions and data requests go to the same
          channel and are routed to the person responsible for data protection.
        </p>

        <h2>What we collect and why</h2>
        <p>
          Only what a specific purpose needs — public pages need nothing. Volunteer applications
          collect identity, location, interests and availability, to review applications and assign
          volunteers. Environmental-concern reports collect category, location and description —
          your contact details are optional, and are used only to follow up on that concern.
          Enquiry and partnership forms collect contact details and your message, to answer you.
          Evidence uploaded with field reports is stored with location and device metadata removed
          at ingest. When donations are enabled, donation records additionally hold your name,
          email, address and PAN as provided, for statutory receipts and tax statements — visible
          only to the finance team.
        </p>

        <h2>Consent and withdrawal</h2>
        <p>
          Marketing consent, where offered, is a separate, un-ticked box and is never required to
          use the site or donate. You can withdraw consent at any time by contacting us; asking us
          to stop or deleting your data does not affect processing already lawfully completed.
        </p>

        <h2>Children</h2>
        <p>
          We do not create accounts for children, and we do not knowingly collect children&apos;s
          personal data. Materials for children are readable without any account. Adults making
          reports that involve children are directed to statutory channels (112 / 1098) rather
          than to us.
        </p>

        <h2>Sharing</h2>
        <p>
          We do not sell personal data and do not run advertising trackers on this site. The only
          processors are the payment gateway (donation processing, when enabled) and our hosting
          provider; each receives only what its function requires.
        </p>

        <h2>Security and breach notification</h2>
        <p>
          Personal data is stored in access-controlled stores with server-side permissions,
          audited administrative actions, and encrypted transport. Evidence files are scanned for
          malicious content at upload. If a personal-data breach occurs, we will notify the Data
          Protection Board of India and the affected individuals as required once those duties
          commence (13 May 2027), and sooner on our own commitment if the risk is material.
        </p>

        <h2>Retention</h2>
        <p>
          Applications are retained while engaging with you and for a defined period afterwards;
          financial records follow statutory retention classes (including an 8-year class for
          donation records); audit records follow a 7-year class; safeguarding records follow our
          safeguarding policy. Deletion requests are honoured subject to statutory retention —
          records that must be kept are anonymised instead, preserving only what the law needs.
        </p>

        <h2>Your rights</h2>
        <p>
          You can ask for a summary of your data, corrections, or erasure, and you can nominate
          another person to exercise these rights in the event of your death or incapacity, by
          contacting us through the <a href="/contact">contact page</a>. We respond within a
          reasonable period and tell you what we did. If you are not satisfied, you may escalate
          to the Data Protection Board of India once its complaint machinery is in operation.
        </p>

        <p className="text-small">
          हिन्दी में यह सूचना <a href="/hi/privacy" hrefLang="hi">गोपनीयता सूचना</a> पर उपलब्ध है।
        </p>
      </div>
    </section>
  );
}
