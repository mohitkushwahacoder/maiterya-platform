import type { Metadata } from "next";

export const metadata: Metadata = { title: "Safeguarding Policy" };

export default function SafeguardingPolicyPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Safeguarding policy</h1>
        <p className="text-small">Version v1 · Published 26 December 2026</p>

        <h2>Our commitment</h2>
        <p>
          Children&apos;s safety comes before any programme outcome. We follow a safeguarding policy
          with a designated focal point, documented procedures and training for everyone working in
          child-facing activities.
        </p>

        <h2>What this means in practice</h2>
        <ul>
          <li>
            Volunteers and staff working in child-facing activities complete safeguarding induction
            and hold current authorisation — the platform enforces this before assignment.
          </li>
          <li>
            Programme records carry aggregate counts only — never the names or identities of
            children.
          </li>
          <li>
            Photographs showing identifiable children are used only with recorded guardian consent,
            limited scope and expiry.
          </li>
          <li>
            This website offers no messaging between adults and children, and no public
            abuse-report inbox — statutory channels are the route for offences.
          </li>
        </ul>

        <h2>Reporting concerns</h2>
        <p>
          If you suspect an offence against a child, report it to the police or the Special Juvenile
          Police Unit without delay — this is the law, and our staff are required to comply. For
          urgent help call 112; for child help call 1098. Concerns about MAITERYA programmes or
          people can be raised with our designated safeguarding focal point through the{" "}
          <a href="/contact">contact page</a>; we act on them immediately, including suspending
          child-facing authorisation while a matter is reviewed.
        </p>
      </div>
    </section>
  );
}
