import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Knowledge Centre",
  description: "Bilingual explainers, guides and resources on climate action and child rights.",
};

export const dynamic = "force-dynamic";

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase();
  const all = await repos().content.knowledgeArticles();
  const articles = query
    ? all.filter(
        (a) =>
          a.title.toLowerCase().includes(query) ||
          a.excerpt.toLowerCase().includes(query) ||
          (a.titleHi ?? "").includes(query) ||
          a.category.toLowerCase().includes(query),
      )
    : all;

  return (
    <section className="section">
      <div className="container">
        <h1>Knowledge centre</h1>
        <p>
          Plain-language explainers in English and Hindi. Safety-critical material is reviewed before
          publication and carries reviewer attribution.
        </p>

        <form action="/knowledge" method="get" role="search" className="search-bar">
          <label htmlFor="kc-search" className="sr-only-label">Search the knowledge centre</label>
          <input
            id="kc-search"
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Search articles, topics…"
          />
          <button type="submit" className="btn btn-outline">Search</button>
        </form>

        {query ? (
          <p className="text-small">
            {articles.length === 0
              ? `No results for “${q}”.`
              : `${articles.length} result(s) for “${q}”.`}
          </p>
        ) : null}

        {articles.length === 0 ? (
          <div className="empty-state">
            <p>Try a different search or browse the categories.</p>
          </div>
        ) : (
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
        )}
      </div>
    </section>
  );
}
