import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Campaigns",
  description: "Active MAITERYA campaigns with objectives, participation options and progress.",
};

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const campaigns = await repos().content.listCampaigns();
  return (
    <section className="section">
      <div className="container">
        <h1>Campaigns</h1>
        <p>
          Time-bound public initiatives with real targets. Progress figures come from approved
          field records — never self-reported numbers.
        </p>

        <ul className="card-list">
          {campaigns.map((c) => {
            const pct = Math.min(100, Math.round((c.progress.done / c.progress.target) * 100));
            return (
              <li key={c.id} className="card project-card">
                <div className="project-meta">
                  <span className={`chip ${c.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
                    {c.code}
                  </span>
                  <span className="project-place">
                    {c.stateName} · {c.startsOn} → {c.endsOn ?? "ongoing"}
                  </span>
                </div>
                <h2>{c.title}</h2>
                <p>{c.summary}</p>
                <p lang="hi" className="text-small">{c.summaryHi}</p>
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
                  {c.progress.done.toLocaleString("en-IN")} / {c.progress.target.toLocaleString("en-IN")}{" "}
                  {c.progress.unit} ({pct}%)
                </p>
                <Link href={`/campaigns/${c.slug}`} className="text-link">Campaign details →</Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
