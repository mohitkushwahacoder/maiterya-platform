import Link from "next/link";

/* ── Public site footer: policies, contact, language, mission line (docs/08 §2) ── */

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="brand-name">MAITERYA</div>
            <p className="footer-mission">Climate Action · Child Rights</p>
            <p className="footer-note">
              A registered non-governmental organisation working across India.
              Registration details are published once verified. {/* docs/14: never auto-fill */}
            </p>
          </div>
          <nav aria-label="Footer — site">
            <h2>Explore</h2>
            <Link href="/programmes">Programmes</Link>
            <Link href="/projects">Projects</Link>
            <Link href="/campaigns">Campaigns</Link>
            <Link href="/events">Events</Link>
            <Link href="/knowledge">Knowledge centre</Link>
            <Link href="/impact">Impact</Link>
          </nav>
          <nav aria-label="Footer — act">
            <h2>Get involved</h2>
            <Link href="/get-involved/volunteer">Volunteer</Link>
            <Link href="/partners">Partner with us</Link>
            <Link href="/donate">Donate</Link>
            <Link href="/child-rights/get-help">Get help: 112 · 1098</Link>
            <Link href="/login">Sign in</Link>
          </nav>
          <nav aria-label="Footer — policies">
            <h2>Policies</h2>
            <Link href="/privacy">Privacy notice</Link>
            <Link href="/terms">Terms of use</Link>
            <Link href="/policies/safeguarding">Safeguarding</Link>
            <Link href="/contact">Contact us</Link>
          </nav>
        </div>
        <p className="footer-bottom">
          © {new Date().getFullYear()} MAITERYA · <Link href="/hi">हिन्दी संस्करण</Link>
        </p>
      </div>
    </footer>
  );
}
