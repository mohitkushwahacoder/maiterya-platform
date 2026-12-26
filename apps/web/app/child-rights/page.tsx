import Link from "next/link";
import { repos } from "@core/repos/demo";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Child Rights",
  description:
    "Child rights awareness, education access and safety education — with verified help routes (112, 1098).",
};

export const dynamic = "force-dynamic";

export default async function ChildRightsPage() {
  const articles = (await repos().content.knowledgeArticles()).filter(
    (a) => a.missionArea === "child_rights",
  );

  return (
    <>
      <section className="hero hero-compact">
        <div className="container">
          <h1>Child Rights</h1>
          <p>
            Rights awareness, education access, and safety education — for children, parents and
            educators. Read freely; no account needed.
          </p>
          <div className="hero-ctas">
            <Link href="/child-rights/get-help" className="btn btn-primary">Get help: 112 · 1098</Link>
            <Link href="/child-rights/resources" className="btn btn-secondary">Resources</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="notice notice-help">
            <h2>If a child is in danger right now</h2>
            <p>
              Call <strong>112</strong> (emergency) or <strong>1098</strong> (Child Helpline). This
              website is not an emergency service.{" "}
              <Link href="/child-rights/get-help" className="text-link">All help contacts →</Link>
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Know your rights</h2>
            <p>Simple, bilingual explainers — reviewed before publication.</p>
          </div>
          <ul className="card-list">
            {articles.map((a) => (
              <li key={a.id} className="card">
                <h3>{a.title}</h3>
                <p>{a.excerpt}</p>
                <p className="article-meta">
                  {a.localeAvailable.includes("hi") ? "English · हिन्दी" : "English"} ·{" "}
                  {new Date(a.publishedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                </p>
                <Link href={`/knowledge/${a.slug}`} className="text-link">Read →</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
