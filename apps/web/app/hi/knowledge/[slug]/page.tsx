import { ArticlesDemo, type ArticleBlock } from "@core/repos/articles";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

const articles = new ArticlesDemo();

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await articles.getPublishedBySlug(slug);
  return {
    title: article?.titleHi ?? article?.title ?? "लेख",
    description: article?.excerptHi ?? article?.excerpt ?? undefined,
  };
}

function Blocks({ blocks }: { blocks: ArticleBlock[] }) {
  return (
    <div className="article-body">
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

export default async function HiArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await articles.getPublishedBySlug(slug);
  if (!article || !article.titleHi || !article.bodyHi) notFound();

  return (
    <article className="section" lang="hi">
      <div className="container narrow">
        <p className="breadcrumb">
          <Link href="/hi">होम</Link> / <Link href="/hi">ज्ञान केंद्र</Link>
        </p>
        <h1>{article.titleHi}</h1>
        <p className="lead">{article.excerptHi ?? article.excerpt}</p>

        <div className="article-meta-row">
          <span className={`chip ${article.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
            {article.category}
          </span>
          <span className="text-small">
            प्रकाशित{" "}
            {article.publishedAt
              ? new Date(article.publishedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })
              : "—"}
          </span>
        </div>

        <Blocks blocks={article.bodyHi} />

        <p className="article-meta">
          लेखक: {article.authorName}
          {article.reviewerName ? ` · समीक्षक: ${article.reviewerName}` : ""}
        </p>
        <p className="text-small">
          <Link href={`/knowledge/${article.slug}`}>English version →</Link>
        </p>
      </div>
    </article>
  );
}
