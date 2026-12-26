"use client";

import Link from "next/link";

/* ── Public site header: nav + persistent CTAs + language switcher (docs/08 §2) ── */

const NAV = [
  { href: "/", key: "nav.home" },
  { href: "/climate", key: "nav.climate" },
  { href: "/child-rights", key: "nav.childrights" },
  { href: "/programmes", key: "nav.programmes" },
  { href: "/projects", key: "nav.projects" },
  { href: "/campaigns", key: "nav.campaigns" },
  { href: "/events", key: "nav.events" },
  { href: "/knowledge", key: "nav.knowledge" },
  { href: "/impact", key: "nav.impact" },
  { href: "/get-involved", key: "nav.getinvolved" },
  { href: "/contact", key: "nav.contact" },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">म</span>
          <span className="brand-name">MAITERYA</span>
        </Link>
        <nav className="nav-primary" aria-label="Primary">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}>
              {n.key === "nav.home" ? "Home" : NAV_LABELS[n.key]}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link href="/get-involved/volunteer" className="btn btn-secondary">
            Volunteer
          </Link>
          <Link href="/donate" className="btn btn-primary">
            Donate
          </Link>
          <Link href="/hi" className="lang-switch" hrefLang="hi">
            हिंदी
          </Link>
        </div>
      </div>
    </header>
  );
}

const NAV_LABELS: Record<string, string> = {
  "nav.home": "Home",
  "nav.climate": "Climate Action",
  "nav.childrights": "Child Rights",
  "nav.programmes": "Programmes",
  "nav.projects": "Projects",
  "nav.campaigns": "Campaigns",
  "nav.events": "Events",
  "nav.knowledge": "Knowledge",
  "nav.impact": "Impact",
  "nav.getinvolved": "Get Involved",
  "nav.contact": "Contact",
};
