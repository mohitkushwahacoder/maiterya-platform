import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Projects" };

export const dynamic = "force-dynamic";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ mission?: string }>;
}) {
  const { mission } = await searchParams;
  let projects = await repos().content.listPublishedProjects();
  if (mission === "climate" || mission === "child_rights") {
    projects = projects.filter((p) => p.missionArea === mission);
  }

  return (
    <section className="section">
      <div className="container">
        <h1>Projects</h1>
        <p>Only published projects appear here — drafts are never publicly visible.</p>

        <nav className="filter-bar" aria-label="Filter by mission area">
          <Link href="/projects" className={mission ? "chip" : "chip chip-active"}>All</Link>
          <Link href="/projects?mission=climate" className={mission === "climate" ? "chip chip-active" : "chip"}>Climate Action</Link>
          <Link href="/projects?mission=child_rights" className={mission === "child_rights" ? "chip chip-active" : "chip"}>Child Rights</Link>
        </nav>

        <ul className="card-list">
          {projects.map((p) => (
            <li key={p.id} className="card project-card">
              <div className="project-meta">
                <span className={`chip ${p.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                  {p.code}
                </span>
                <span className="project-place">
                  {p.stateName}{p.districtName ? ` · ${p.districtName}` : ""} · since {p.startedOn}
                </span>
              </div>
              <h2>{p.title}</h2>
              <p>{p.summary}</p>
              <p lang="hi" className="text-small">{p.summaryHi}</p>
              <Link href={`/projects/${p.slug}`} className="text-link">View project →</Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
