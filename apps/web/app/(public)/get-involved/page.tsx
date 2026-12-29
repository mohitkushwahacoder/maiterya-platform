import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Get Involved" };

export default function GetInvolvedPage() {
  return (
    <section className="section">
      <div className="container">
        <h1>Get involved</h1>
        <p>Three routes — whatever time you have.</p>
        <div className="grid-3">
          <Link href="/get-involved/volunteer" className="card cta-card">
            <h2>Volunteer</h2>
            <p>Apply once; our team reviews and assigns you to real activities.</p>
          </Link>
          <Link href="/partners" className="card cta-card">
            <h2>Partner</h2>
            <p>Schools, institutions and companies working with our programmes.</p>
          </Link>
          <Link href="/donate" className="card cta-card">
            <h2>Donate</h2>
            <p>Read how funding works and what opens when.</p>
          </Link>
        </div>
      </div>
    </section>
  );
}
