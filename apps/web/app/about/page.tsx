import type { Metadata } from "next";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>About MAITERYA</h1>
        <p>
          MAITERYA is a registered non-governmental organisation in India working across two mission
          areas: climate change and environmental sustainability; and child rights, education and
          protection.
        </p>

        <h2>How we work</h2>
        <p>
          Field activities are recorded as structured reports with evidence, reviewed by
          supervisors, and only approved data becomes public impact. Corrections are versioned, never
          silent. Volunteers are onboarded with a code of conduct, and anyone working in
          child-facing activities completes safeguarding induction and authorisation first.
        </p>

        <h2>Transparency</h2>
        <p>
          Our registration and exemption numbers, audited accounts and policies are published on
          this site once verified from our records. Where legal status is still being confirmed, we
          say so plainly rather than claim it.
        </p>

        <h2>Policies</h2>
        <ul className="link-list">
          <li><a href="/policies/safeguarding">Safeguarding policy</a></li>
          <li><a href="/privacy">Privacy notice</a></li>
          <li><a href="/terms">Terms of use</a></li>
        </ul>
      </div>
    </section>
  );
}
