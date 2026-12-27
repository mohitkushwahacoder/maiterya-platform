import type { MetadataRoute } from "next";

/** robots.txt (NFR-SEO): public site indexable; app/api/auth areas excluded. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/app", "/api/"],
      },
    ],
    sitemap: "https://maiterya.example/sitemap.xml",
  };
}
