import { repos } from "@core/repos/demo";
import { ArticlesDemo } from "@core/repos/articles";
import { publicImpactSummary } from "@core/repos/platform";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/content — published items across types (docs/12 §2.1).
 * ?type=articles|projects|campaigns|events|programmes|help
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "articles";
  const articles = new ArticlesDemo();

  switch (type) {
    case "articles": {
      const rows = await articles.list({ status: ["published"] });
      return ok({
        items: rows.map((a) => ({
          type: "article", slug: a.slug, title: a.title, titleHi: a.titleHi,
          excerpt: a.excerpt, category: a.category, missionArea: a.missionArea,
          publishedAt: a.publishedAt,
        })),
      });
    }
    case "projects": {
      const rows = await repos().content.listPublishedProjects();
      return ok({ items: rows.map((p) => ({ type: "project", slug: p.slug, title: p.title, missionArea: p.missionArea, state: p.stateName, status: p.status, summary: p.summary })) });
    }
    case "campaigns": {
      const rows = await repos().content.listCampaigns();
      return ok({ items: rows.map((c) => ({ type: "campaign", slug: c.slug, title: c.title, missionArea: c.missionArea, status: c.status, progress: c.progress })) });
    }
    case "events": {
      const rows = await repos().content.listUpcomingEvents();
      return ok({ items: rows.map((e) => ({ type: "event", slug: e.slug, title: e.title, startsAt: e.startsAt, venue: e.venue, eventType: e.eventType })) });
    }
    case "programmes": {
      const rows = await repos().content.listProgrammes();
      return ok({ items: rows.map((p) => ({ type: "programme", slug: p.slug, name: p.name, missionArea: p.missionArea, projectCount: p.projectCount })) });
    }
    case "impact": {
      return ok({ items: publicImpactSummary() });
    }
    case "help": {
      const rows = await repos().content.helpContacts();
      return ok({ items: rows.map((h) => ({ type: "help", nameEn: h.nameEn, nameHi: h.nameHi, number: h.number, whenToUseEn: h.whenToUseEn })) });
    }
    default:
      return ok({ items: [], message: "Unknown type. Use articles|projects|campaigns|events|programmes|impact|help." });
  }
}
