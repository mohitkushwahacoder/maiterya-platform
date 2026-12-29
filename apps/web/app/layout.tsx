import type { Metadata, Viewport } from "next";
import "./globals.css";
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

/* Root layout is chrome-free: the public site renders its own header/footer
   (app/(public)/layout.tsx) and the workspace renders the admin shell
   (app/app/layout.tsx). This keeps the two experiences structurally
   separate (public website vs authenticated platform). */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
