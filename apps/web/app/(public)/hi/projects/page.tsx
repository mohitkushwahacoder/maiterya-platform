import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "परियोजनाएँ" };
export const dynamic = "force-dynamic";

export default async function HiProjectsPage() {
  const projects = await repos().content.listPublishedProjects();
  return (
    <section className="section" lang="hi">
      <div className="container">
        <h1>परियोजनाएँ</h1>
        <p>केवल प्रकाशित परियोजनाएँ यहाँ दिखती हैं — ड्राफ़्ट कभी सार्वजनिक नहीं होते।</p>
        <ul className="card-list">
          {projects.map((p) => (
            <li key={p.id} className="card project-card">
              <span className="chip chip-climate">{p.code}</span>
              <h2>{p.titleHi ?? p.title}</h2>
              <p>{p.summaryHi ?? p.summary}</p>
              <p className="project-place">{p.stateName}{p.districtName ? ` · ${p.districtName}` : ""}</p>
            </li>
          ))}
        </ul>
        <p className="text-small">
          <Link href="/projects">English version →</Link>
        </p>
      </div>
    </section>
  );
}
