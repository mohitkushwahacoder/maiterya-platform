import { ArticlesDemo } from "@core/repos/articles";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Knowledge Centre",
  description: "Bilingual explainers, guides and resources on climate action and child rights.",
};

export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

const CATEGORY_LABEL: Record<string, string> = {
  environment: "Environment",
  rights: "Rights",
  education: "Education",
  health: "Health",
  "how-to": "How-to",
  research: "Research",
};

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase();
  const all = (await articles.list({ status: ["published"] })).sort((a, b) =>
    (a.publishedAt ?? a.updatedAt) < (b.publishedAt ?? b.updatedAt) ? 1 : -1,
  );
  const articlesList = query
    ? all.filter(
        (a) =>
          a.title.toLowerCase().includes(query) ||
          a.excerpt.toLowerCase().includes(query) ||
          (a.titleHi ?? "").includes(query) ||
          a.category.toLowerCase().includes(query) ||
          a.body.some((b) => "text" in b && b.text.toLowerCase().includes(query)),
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
            {articlesList.length === 0
              ? `No results for “${q}”.`
              : `${articlesList.length} result(s) for “${q}”.`}
          </p>
        ) : null}

        {articlesList.length === 0 ? (
          <div className="empty-state">
            <p>Try a different search or browse the categories.</p>
          </div>
        ) : (
          <ul className="card-list">
            {articlesList.map((a) => (
              <li key={a.id} className="card article-card">
                <div className="project-meta">
                  <span className={`chip ${a.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                    {CATEGORY_LABEL[a.category] ?? a.category}
                  </span>
                  {a.safetyCritical ? (
                    <span className="status-chip status-warn">Safety-critical</span>
                  ) : null}
                </div>
                <h2>{a.title}</h2>
                {a.titleHi ? <p lang="hi" className="text-small">{a.titleHi}</p> : null}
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
