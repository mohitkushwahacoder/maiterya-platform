import { ArticlesDemo } from "@core/repos/articles";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/knowledge/search?q= — ranked, published-only (docs/12 §2.1).
 * Ranking: title hits score highest, then excerpt, then body text.
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase();
  if (!q) return ok({ results: [], query: "" });

  const rows = await new ArticlesDemo().list({ status: ["published"] });
  const scored = rows
    .map((a) => {
      const title = a.title.toLowerCase();
      const excerpt = a.excerpt.toLowerCase();
      const titleHi = a.titleHi ?? "";
      const bodyHit = a.body.some((b) => "text" in b && b.text.toLowerCase().includes(q));
      let score = 0;
      if (title.includes(q)) score += 10;
      if (title.startsWith(q)) score += 5;
      if (excerpt.includes(q)) score += 4;
      if (titleHi.includes(q)) score += 3;
      if (a.category.toLowerCase().includes(q)) score += 2;
      if (bodyHit) score += 1;
      return { a, score };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, 20);

  return ok({
    query: q,
    results: scored.map(({ a, score }) => ({
      slug: a.slug,
      title: a.title,
      excerpt: a.excerpt,
      category: a.category,
      missionArea: a.missionArea,
      localeAvailable: a.titleHi && a.bodyHi ? ["en", "hi"] : ["en"],
      score,
    })),
  });
}
