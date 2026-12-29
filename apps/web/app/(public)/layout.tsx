import { SiteHeader } from "@ui/site-header";
import { SiteFooter } from "@ui/site-footer";

/* Public website chrome: brand header + footer. Everything under (public)
   is visitor-facing; authenticated staff pages live under /app. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
