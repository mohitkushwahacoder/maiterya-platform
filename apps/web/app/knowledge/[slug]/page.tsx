import { ArticlesDemo, type Article, type ArticleBlock } from "@core/repos/articles";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await articles.getPublishedBySlug(slug);
  return {
    title: article ? article.title : "Article",
    description: article?.excerpt ?? undefined,
    alternates: article?.titleHi ? { languages: { hi: `/hi/knowledge/${slug}`, en: `/knowledge/${slug}` } } : undefined,
  };
}

function Blocks({ blocks, lang }: { blocks: ArticleBlock[]; lang?: string }) {
  return (
    <div className="article-body" {...(lang ? { lang } : {})}>
      {blocks.map((b, i) => {
        if (b.kind === "heading") return <h2 key={i}>{b.text}</h2>;
        if (b.kind === "list")
          return (
            <ul key={i} className="article-list">
              {b.items.map((it, j) => (
                <li key={j}>{it}</li>
              ))}
            </ul>
          );
        if (b.kind === "callout")
          return (
            <aside key={i} className={`notice ${b.variant === "warn" ? "notice-help" : "notice-info"}`}>
              {b.title ? <h2>{b.title}</h2> : null}
              <p>{b.text}</p>
            </aside>
          );
        return <p key={i}>{b.text}</p>;
      })}
    </div>
  );
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await articles.getPublishedBySlug(slug);
  if (!article) notFound();

  const hasHi = !!article.bodyHi && !!article.titleHi;

  return (
    <article className="section">
      <div className="container narrow">
        <p className="breadcrumb">
          <Link href="/knowledge">Knowledge</Link> /{" "}
          {CATEGORY_LABEL[article.category] ?? article.category}
        </p>
        <h1>{article.title}</h1>
        {article.titleHi ? (
          <p lang="hi" className="text-small">
            {hasHi ? (
              <>यह लेख हिन्दी में भी उपलब्ध है — <Link href={`/hi/knowledge/${article.slug}`}>हिन्दी में पढ़ें</Link></>
            ) : (
              <>हिन्दी अनुवाद प्रगति पर है।</>
            )}
          </p>
        ) : (
          <p className="text-small text-muted">Hindi translation in progress.</p>
        )}
        <p className="lead">{article.excerpt}</p>

        <div className="article-meta-row">
          <span className={`chip ${article.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
            {CATEGORY_LABEL[article.category] ?? article.category}
          </span>
          {article.safetyCritical ? (
            <span className="status-chip status-warn">Safety-critical · reviewed</span>
          ) : null}
          <span className="text-small">
            Published{" "}
            {article.publishedAt
              ? new Date(article.publishedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })
              : "—"}
          </span>
        </div>

        <Blocks blocks={article.body} />

        <p className="article-meta">
          Written by {article.authorName}
          {article.reviewerName ? ` · reviewed by ${article.reviewerName}` : ""}
        </p>
      </div>
    </article>
  );
}
