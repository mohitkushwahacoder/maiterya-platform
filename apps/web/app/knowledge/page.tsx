import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Knowledge Centre",
  description: "Bilingual explainers, guides and resources on climate action and child rights.",
};

export const dynamic = "force-dynamic";

export default async function KnowledgePage() {
  const articles = await repos().content.knowledgeArticles();
  return (
    <section className="section">
      <div className="container">
        <h1>Knowledge centre</h1>
        <p>
          Plain-language explainers in English and Hindi. Safety-critical material is reviewed before
          publication and carries reviewer attribution.
        </p>
        <ul className="card-list">
          {articles.map((a) => (
            <li key={a.id} className="card">
              <div className="project-meta">
                <span className={`chip ${a.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                  {a.category}
                </span>
                <span className="project-place">
                  {a.localeAvailable.includes("hi") ? "English · हिन्दी" : "English"}
                </span>
              </div>
              <h2>{a.title}</h2>
              <p>{a.excerpt}</p>
              <Link href={`/knowledge/${a.slug}`} className="text-link">Read →</Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
