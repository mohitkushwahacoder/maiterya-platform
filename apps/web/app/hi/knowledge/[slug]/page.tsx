import { repos } from "@core/repos/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export default async function HiArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = (await repos().content.knowledgeArticles()).find(
    (a) => a.slug === slug && a.localeAvailable.includes("hi"),
  );
  if (!article) notFound();

  return (
    <article className="section" lang="hi">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/hi">होम</Link> / ज्ञान केंद्र</p>
        <h1>{article.titleHi ?? article.title}</h1>
        <p className="lead">{article.excerptHi ?? article.excerpt}</p>
        <p className="article-meta">
          प्रकाशित {new Date(article.publishedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
        </p>
        <p className="text-small">
          <Link href={`/knowledge/${article.slug}`}>English version →</Link>
        </p>
      </div>
    </article>
  );
}
