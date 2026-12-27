import { repos } from "@core/repos/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const campaign = (await repos().content.listCampaigns()).find((c) => c.slug === slug);
  if (!campaign) notFound();

  const pct = Math.min(100, Math.round((campaign.progress.done / campaign.progress.target) * 100));

  return (
    <article className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/campaigns">Campaigns</Link> / {campaign.code}</p>
        <h1>{campaign.title}</h1>
        <p lang="hi" className="text-small">{campaign.titleHi}</p>
        <p className="project-meta">
          <span className={`chip ${campaign.missionArea === "climate" ? "chip-climate" : "chip-child-rights"}`}>
            {campaign.missionArea === "climate" ? "Climate Action" : "Child Rights"}
          </span>{" "}
          <span className="project-place">
            {campaign.stateName} · {campaign.startsOn} → {campaign.endsOn ?? "ongoing"}
          </span>
        </p>

        <h2>What this campaign does</h2>
        <p>{campaign.summary}</p>
        <p lang="hi">{campaign.summaryHi}</p>

        <h2>Progress</h2>
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${campaign.title} progress`}
        >
          <div className="progress-bar" style={{ width: `${pct}%` }} />
        </div>
        <p className="progress-meta">
          {campaign.progress.done.toLocaleString("en-IN")} / {campaign.progress.target.toLocaleString("en-IN")}{" "}
          {campaign.progress.unit} ({pct}%) — from approved field records only.
        </p>

        <h2>Participate</h2>
        <p>
          Join a field activity through an event, or apply to volunteer for campaign work. Progress
          updates are published as activities are verified.
        </p>
        <div className="hero-ctas">
          <Link href="/events" className="btn btn-primary">See related events</Link>
          <Link href="/get-involved/volunteer" className="btn btn-secondary">Volunteer</Link>
        </div>
      </div>
    </article>
  );
}
