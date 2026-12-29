"use client";

import Link from "next/link";
import { useState } from "react";

/* ── Public site header (docs/08 §2): brand · primary nav · persistent CTAs ·
   language switch. Mobile: disclosure menu; desktop: one aligned nav row so
   nav items never wrap raggedly. ── */

const NAV = [
  { href: "/climate", label: "Climate Action" },
  { href: "/child-rights", label: "Child Rights" },
  { href: "/programmes", label: "Programmes" },
  { href: "/projects", label: "Projects" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/events", label: "Events" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/impact", label: "Impact" },
  { href: "/get-involved", label: "Get Involved" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="म MAITERYA home">
          {/* the DOM text node space keeps the accessible name in sync with the
              rendered text (WCAG 2.5.3 label-in-name, axe label-content-name-mismatch) */}
          <span className="brand-mark" aria-hidden="true">म</span>{" "}
          <span className="brand-name">MAITERYA</span>
        </Link>

        <nav className="nav-primary" aria-label="Primary">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link href="/login" className="nav-login">Login</Link>
          <Link href="/hi" className="lang-switch" hrefLang="hi">हिंदी</Link>
          <Link href="/get-involved/volunteer" className="btn btn-secondary btn-sm">Volunteer</Link>
          <Link href="/donate" className="btn btn-primary btn-sm">Donate</Link>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            Menu
          </button>
        </div>
      </div>

      {open ? (
        <div id="mobile-menu" className="nav-drawer">
          <nav className="container" aria-label="Mobile">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)}>
                {n.label}
              </Link>
            ))}
          </nav>
          {/* a11y fix: the header Login link / lang switch / CTAs disappear on
              narrow viewports, so the drawer must keep every one of them
              reachable — otherwise sign-in has no visible entry point. */}
          <div className="container drawer-actions">
            <Link href="/login" className="nav-login" onClick={() => setOpen(false)}>
              Login
            </Link>
            <Link href="/hi" className="lang-switch" hrefLang="hi" onClick={() => setOpen(false)}>
              हिंदी
            </Link>
            <Link
              href="/get-involved/volunteer"
              className="btn btn-secondary btn-sm"
              onClick={() => setOpen(false)}
            >
              Volunteer
            </Link>
            <Link href="/donate" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>
              Donate
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
