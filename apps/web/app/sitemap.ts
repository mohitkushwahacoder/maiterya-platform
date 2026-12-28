import type { MetadataRoute } from "next";
import { repos } from "@core/repos/demo";

export const dynamic = "force-dynamic";

/** Public sitemap (NFR-SEO): static public pages + dynamic project/event/campaign/knowledge slugs. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://maiterya.example";
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    "", "/climate", "/child-rights", "/child-rights/get-help", "/child-rights/resources",
    "/programmes", "/projects", "/campaigns", "/events", "/knowledge", "/impact",
    "/get-involved", "/get-involved/volunteer", "/concerns", "/partners", "/donate",
    "/contact", "/about", "/privacy", "/terms", "/policies/safeguarding",
    "/hi", "/hi/projects", "/hi/privacy", "/hi/terms",
  ].map((path) => ({
    url: `${base}${path || "/"}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: path === "" || path === "/hi" ? 1 : 0.7,
  }));

  const [projects, events, campaigns, articles] = await Promise.all([
    repos().content.listPublishedProjects(),
    repos().content.listUpcomingEvents(),
    repos().content.listCampaigns(),
    repos().content.knowledgeArticles(),
  ]);

  const dynamicRoutes: MetadataRoute.Sitemap = [
    ...projects.map((p) => `/projects/${p.slug}`),
    ...events.map((e) => `/events/${e.slug}`),
    ...campaigns.map((c) => `/campaigns/${c.slug}`),
    ...articles.map((a) => `/knowledge/${a.slug}`),
  ].map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  return [...staticRoutes, ...dynamicRoutes];
}
