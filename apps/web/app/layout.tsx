import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@ui/site-header";
import { SiteFooter } from "@ui/site-footer";
import { PwaRegister } from "@ui/pwa-register";

export const viewport: Viewport = {
  // PWA install chrome colour (R5 offline evaluation) — matches the manifest
  themeColor: "#2c6b49",
};

export const metadata: Metadata = {
  title: {
    default: "MAITERYA — Climate Action & Child Rights",
    template: "%s · MAITERYA",
  },
  description:
    "MAITERYA works on climate change and child rights in India. Join campaigns, volunteer, learn, and see verified impact.",
  metadataBase: new URL("https://maiterya.example"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <PwaRegister />
      </body>
    </html>
  );
}
