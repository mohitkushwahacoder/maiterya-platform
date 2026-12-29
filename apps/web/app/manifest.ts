import type { MetadataRoute } from "next";

/* ── PWA manifest (R5 "PWA offline evaluation for field data capture",
   docs/17): lets field staff install the capture surface on a phone. The
   service worker (public/sw.js) serves an offline fallback page; report
   text queues client-side in the outbox (ui/outbox.ts). ── */

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MAITERYA — Climate Action & Child Rights",
    short_name: "MAITERYA",
    description:
      "MAITERYA works on climate change and child rights in India. Field reporting keeps working offline.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "en",
    background_color: "#fdfcf8",
    theme_color: "#2c6b49",
    categories: ["education", "social"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
