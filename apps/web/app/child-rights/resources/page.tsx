import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Resources",
  description: "Child-rights educational resources and downloadable material.",
};

export const dynamic = "force-dynamic";

export default async function ResourcesPage() {
  const articles = (await repos().content.knowledgeArticles()).filter(
    (a) => a.missionArea === "child_rights",
  );
  return (
    <section className="section">
      <div className="container">
        <h1>Resources</h1>
        <p>
          Classroom- and community-ready material, bilingual where indicated. Reviewed before
          publication.
        </p>
        <ul className="card-list">
          {articles.map((a) => (
            <li key={a.id} className="card">
              <h2>{a.title}</h2>
              {a.titleHi ? <p lang="hi">{a.titleHi}</p> : null}
              <p>{a.excerpt}</p>
              <Link href={`/knowledge/${a.slug}`} className="text-link">Open →</Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
