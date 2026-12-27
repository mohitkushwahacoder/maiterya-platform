import Link from "next/link";

export default function NotFound() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Page not found</h1>
        <p>
          The page you were looking for doesn&apos;t exist or isn&apos;t published. Try one of these
          instead:
        </p>
        <ul className="link-list">
          <li><Link href="/">Home</Link></li>
          <li><Link href="/projects">Projects</Link></li>
          <li><Link href="/events">Events</Link></li>
          <li><Link href="/knowledge">Knowledge centre</Link></li>
          <li><Link href="/child-rights/get-help">Get help: 112 · 1098</Link></li>
        </ul>
        <p lang="hi" className="text-small">
          यह पृष्ठ नहीं मिला — <Link href="/hi">हिन्दी मुखपृष्ठ</Link> देखें।
        </p>
      </div>
    </section>
  );
}
