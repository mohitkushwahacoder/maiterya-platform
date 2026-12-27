import { ArticlesDemo } from "@core/repos/articles";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, notFound } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/content/:slug — published article detail (EN/HI via ?locale=, docs/12 §2.1). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { slug } = await params;
  const locale = new URL(req.url).searchParams.get("locale") === "hi" ? "hi" : "en";
  const article = await new ArticlesDemo().getPublishedBySlug(slug);
  if (!article) return notFound("Article not found.");

  if (locale === "hi") {
    if (!article.titleHi || !article.bodyHi) {
      return ok({ locale, availableLocales: ["en"], message: "Hindi translation not yet available." });
    }
    return ok({
      locale,
      availableLocales: ["en", "hi"],
      article: {
        slug: article.slug, title: article.titleHi, excerpt: article.excerptHi ?? article.excerpt,
        category: article.category, missionArea: article.missionArea,
        body: article.bodyHi, publishedAt: article.publishedAt,
      },
    });
  }

  return ok({
    locale,
    availableLocales: article.titleHi && article.bodyHi ? ["en", "hi"] : ["en"],
    article: {
      slug: article.slug, title: article.title, titleHi: article.titleHi,
      excerpt: article.excerpt, category: article.category, missionArea: article.missionArea,
      body: article.body, publishedAt: article.publishedAt,
      safetyCritical: article.safetyCritical,
      authorName: article.authorName, reviewerName: article.reviewerName,
    },
  });
}
