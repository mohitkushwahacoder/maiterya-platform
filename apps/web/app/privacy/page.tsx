import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Notice" };

export default function PrivacyPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Privacy notice</h1>
        <p className="text-small">Version v1 · Last updated 26 December 2026</p>

        <h2>What we collect</h2>
        <p>
          Only what a specific purpose needs. Public pages need nothing. Volunteer applications
          collect identity, location, interests and availability. Environmental-concern reports
          collect category, location and description — your contact details are optional. Enquiry
          forms collect contact details and your message.
        </p>

        <h2>How we use it</h2>
        <p>
          To review applications and assign volunteers; to review and act on environmental
          concerns; to answer enquiries. We do not sell or share personal data, and we do not run
          third-party advertising trackers on child-related pages.
        </p>

        <h2>Children</h2>
        <p>
          We do not create accounts for children, and we do not knowingly collect children&apos;s
          personal data. Materials for children are readable without any account.
        </p>

        <h2>Retention</h2>
        <p>
          Applications are retained while engaging with you and for a defined period afterwards;
          financial records follow statutory retention rules; safeguarding records follow our
          safeguarding policy. Deletion requests are honoured subject to statutory retention.
        </p>

        <h2>Your rights</h2>
        <p>
          You can ask for a copy of your data, corrections, or deletion by contacting us through
          the contact page. We respond within a reasonable period.
        </p>
      </div>
    </section>
  );
}
