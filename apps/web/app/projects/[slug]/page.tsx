import { repos } from "@core/repos/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // publication gate: only published/active/completed statuses resolve (FR-PROG-003)
  const project = (await repos().content.listPublishedProjects()).find((p) => p.slug === slug);
  if (!project) notFound();

  return (
    <article className="section">
      <div className="container narrow">
        <p className="breadcrumb">
          <Link href="/projects">Projects</Link> / {project.code}
        </p>
        <h1>{project.title}</h1>
        <p className="project-meta">
          <span className={`chip ${project.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
            {project.missionArea === "climate" ? "Climate Action" : "Child Rights"}
          </span>{" "}
          <span className="project-place">
            {project.stateName}{project.districtName ? ` · ${project.districtName}` : ""} · since {project.startedOn}
          </span>
        </p>

        <h2>What this project does</h2>
        <p>{project.summary}</p>
        <p lang="hi">{project.summaryHi}</p>

        <h2>Status</h2>
        <p>
          <span className="status-chip status-ok">{project.status}</span>
        </p>

        <h2>Participate</h2>
        <p>
          Volunteers join field activities through assignments after application and approval.
          Upcoming activities for this project appear on the events page.
        </p>
        <div className="hero-ctas">
          <Link href="/get-involved/volunteer" className="btn btn-primary">Volunteer for this work</Link>
          <Link href="/events" className="btn btn-secondary">Upcoming events</Link>
        </div>
      </div>
    </article>
  );
}
