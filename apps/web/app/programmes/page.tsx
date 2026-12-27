import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Programmes",
  description: "MAITERYA's sustained areas of work under Climate Action and Child Rights.",
};

export const dynamic = "force-dynamic";

export default async function ProgrammesPage() {
  const programmes = await repos().content.listProgrammes();
  return (
    <section className="section">
      <div className="container">
        <h1>Programmes</h1>
        <p>
          A programme is a sustained area of work; projects run under it. Programmes organise our
          long-term commitments across both missions.
        </p>
        <ul className="card-list">
          {programmes.map((p) => (
            <li key={p.id} className="card project-card">
              <div className="project-meta">
                <span className={`chip ${p.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                  {p.missionArea === "climate" ? "Climate Action" : "Child Rights"}
                </span>
                <span className="project-place">{p.projectCount} projects</span>
              </div>
              <h2>{p.name}</h2>
              <p>{p.summary}</p>
              <p lang="hi" className="text-small">{p.nameHi}</p>
              <Link href={`/projects?mission=${p.missionArea}`} className="text-link">
                Related projects →
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
