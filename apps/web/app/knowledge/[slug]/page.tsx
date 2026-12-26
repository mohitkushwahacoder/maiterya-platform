import { repos } from "@core/repos/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = (await repos().content.knowledgeArticles()).find((a) => a.slug === slug);
  return {
    title: article ? article.title : "Article",
    description: article?.excerpt ?? undefined,
    alternates: article?.localeAvailable.includes("hi")
      ? { languages: { hi: `/hi/knowledge/${slug}`, en: `/knowledge/${slug}` } }
      : undefined,
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = (await repos().content.knowledgeArticles()).find((a) => a.slug === slug);
  if (!article) notFound();

  return (
    <article className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/knowledge">Knowledge</Link> / {article.category}</p>
        <h1>{article.title}</h1>
        {article.localeAvailable.includes("hi") ? (
          <p lang="hi" className="text-small">
            यह लेख हिन्दी में भी उपलब्ध है — <Link href={`/hi/knowledge/${article.slug}`}>हिन्दी में पढ़ें</Link>
          </p>
        ) : (
          <p className="text-small text-muted">Hindi translation in progress.</p>
        )}
        <p className="lead">{article.excerpt}</p>
        <div className="article-body">
          <p>
            This is a placeholder body seeded for demonstration. In production, the body renders
            from the bilingual content model with reviewed translations, reviewer attribution and a
            last-reviewed date on safety-critical pieces.
          </p>
        </div>
        <p className="article-meta">
          Published {new Date(article.publishedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
        </p>
      </div>
    </article>
  );
}
