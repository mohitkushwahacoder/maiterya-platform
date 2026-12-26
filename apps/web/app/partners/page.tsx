import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Partnerships",
  description: "Schools, institutions and CSR partners working with MAITERYA's programmes.",
};

export default function PartnersPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Partner with us</h1>
        <p>
          Schools, community institutions and companies work with MAITERYA&apos;s programmes — with
          verified, auditable reporting on utilisation and impact.
        </p>

        <ul className="card-list">
          <li className="card">
            <h2>Schools &amp; institutions</h2>
            <p>
              Education programmes, eco-clubs, plantation with maintenance, clean-up drives, and
              child-rights awareness sessions — delivered with our bilingual material and safeguarding
              practice.
            </p>
            <Link href="/contact" className="text-link">Discuss a school partnership →</Link>
          </li>
          <li className="card">
            <h2>CSR &amp; corporate</h2>
            <p>
              Project-wise proposals with budgets, structured progress reports and impact evidence
              for your CSR reporting. CSR implementing-agency registration status is confirmed in
              our documentation before engagement.
            </p>
            <Link href="/contact" className="text-link">Talk to the partnerships team →</Link>
          </li>
          <li className="card">
            <h2>Community groups</h2>
            <p>Local clean-ups, plantation and awareness campaigns — co-run with residents.</p>
            <Link href="/contact" className="text-link">Start a conversation →</Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
