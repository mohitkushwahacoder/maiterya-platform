import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MAITERYA — Climate Action & Child Rights",
  description:
    "Work with us on climate action and child rights in India: campaigns, volunteering, bilingual knowledge, and verified impact.",
};

export const dynamic = "force-dynamic"; // demo repos are per-process

export default async function HomePage() {
  const [projects, events, impact, campaigns] = await Promise.all([
    repos().content.listPublishedProjects(),
    repos().content.listUpcomingEvents(),
    repos().content.impactMetrics(),
    repos().content.listCampaigns(),
  ]);

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container">
          <h1 id="hero-title">A digital home for climate action and child rights in India</h1>
          <p>
            MAITERYA works with communities, schools and volunteers — planting trees, cleaning
            neighbourhoods, and protecting children&apos;s rights. Browse freely; join when you&apos;re ready.
          </p>
          <div className="hero-ctas">
            <Link href="/projects" className="btn btn-primary">Explore projects</Link>
            <Link href="/get-involved/volunteer" className="btn btn-secondary">Volunteer</Link>
            <Link href="/donate" className="btn btn-outline">Donate</Link>
          </div>
        </div>
      </section>

      <section className="section mission-cards" aria-label="Our two mission areas">
        <div className="container grid-2">
          <article className="card mission-card climate">
            <h2>Climate Action</h2>
            <p>
              Plantation drives, waste and water work, clean-up campaigns, and environmental
              education in schools and communities.
            </p>
            <Link href="/climate" className="text-link">Explore climate work →</Link>
          </article>
          <article className="card mission-card child-rights">
            <h2>Child Rights</h2>
            <p>
              Rights awareness, education access, and safety education for children, parents and
              educators — with verified help routes.
            </p>
            <Link href="/child-rights" className="text-link">Explore child rights work →</Link>
          </article>
        </div>
      </section>

      <section className="section" aria-labelledby="impact-title">
        <div className="container">
          <div className="section-head">
            <h2 id="impact-title">Verified impact</h2>
            <p>Every figure comes from an approved record with evidence, unit and period.</p>
          </div>
          <ul className="impact-strip">
            {impact.map((m) => (
              <li key={m.key} className="impact-tile">
                <span className="impact-value">{m.value.toLocaleString("en-IN")}</span>
                <span className="impact-unit">{m.unit}</span>
                <span className="impact-name">
                  {m.nameEn} <em>({m.periodLabel})</em>
                </span>
                <span className="impact-verified" title="Verified observation">
                  ✓ Verified
                </span>
              </li>
            ))}
          </ul>
          <p className="text-center mt-4">
            <Link href="/impact" className="text-link">See the impact dashboard →</Link>
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="projects-title">
        <div className="container">
          <div className="section-head">
            <h2 id="projects-title">Active projects</h2>
          </div>
          <ul className="card-list">
            {projects.map((p) => (
              <li key={p.id} className="card project-card">
                <div className="project-meta">
                  <span className="chip chip-climate">{p.code}</span>
                  <span className="project-place">{p.stateName}{p.districtName ? ` · ${p.districtName}` : ""}</span>
                </div>
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
                <Link href={`/projects/${p.slug}`} className="text-link">View project →</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" aria-labelledby="campaigns-title">
        <div className="container">
          <div className="section-head">
            <h2 id="campaigns-title">Active campaigns</h2>
            <p>Time-bound initiatives with real targets — progress from approved field records only.</p>
          </div>
          <ul className="card-list">
            {campaigns.map((c) => {
              const pct = Math.min(100, Math.round((c.progress.done / c.progress.target) * 100));
              return (
                <li key={c.id} className="card project-card">
                  <div className="project-meta">
                    <span className={`chip ${c.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                      {c.code}
                    </span>
                    <span className="project-place">{c.stateName} · until {c.endsOn ?? "ongoing"}</span>
                  </div>
                  <h3>{c.title}</h3>
                  <p>{c.summary}</p>
                  <div
                    className="progress"
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${c.title} progress`}
                  >
                    <div className="progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="progress-meta">
                    {c.progress.done.toLocaleString("en-IN")} / {c.progress.target.toLocaleString("en-IN")} {c.progress.unit}
                  </p>
                  <Link href={`/campaigns/${c.slug}`} className="text-link">Campaign details →</Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-4">
            <Link href="/campaigns" className="text-link">All campaigns →</Link> ·{" "}
            <Link href="/programmes" className="text-link">Our programmes →</Link>
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="events-title">
        <div className="container">
          <div className="section-head">
            <h2 id="events-title">Upcoming events</h2>
          </div>
          {events.length === 0 ? (
            <p className="empty-state">No upcoming events right now — check back soon.</p>
          ) : (
            <ul className="event-list">
              {events.map((e) => (
                <li key={e.id} className="card event-row">
                  <div className="event-date">
                    <span className="event-day">{new Date(e.startsAt).toLocaleDateString("en-IN", { day: "numeric" })}</span>
                    <span className="event-month">{new Date(e.startsAt).toLocaleDateString("en-IN", { month: "short" })}</span>
                  </div>
                  <div className="event-body">
                    <h3>{e.title}</h3>
                    <p className="event-venue">{e.venue}</p>
                    {e.capacity ? <p className="event-capacity">Capacity: {e.capacity}</p> : null}
                    <Link href={`/events/${e.slug}`} className="text-link">Details & registration →</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="section how-to-help" aria-labelledby="help-title">
        <div className="container grid-3">
          <div>
            <h2 id="help-title">How to help</h2>
            <p>Three routes, whatever time you have.</p>
          </div>
          <Link href="/get-involved/volunteer" className="card cta-card">
            <h3>Volunteer</h3><p>Join field activities across our programmes.</p>
          </Link>
          <Link href="/knowledge" className="card cta-card">
            <h3>Learn</h3><p>Bilingual explainers, guides and resources.</p>
          </Link>
          <Link href="/donate" className="card cta-card">
            <h3>Donate</h3><p>See how contributions are used, transparently.</p>
          </Link>
        </div>
      </section>
    </>
  );
}
