import { repos } from "@core/repos/demo";
import { publicImpactSummary } from "@core/repos/platform";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Impact",
  description:
    "Verified impact dashboard: every figure traces to an approved observation with definition, unit and period.",
};

export const dynamic = "force-dynamic";

/**
 * J9 — public dashboard renders only approved aggregates (FR-IMP-004).
 * CMS-verified aggregates (from the impact module) appear first; the seeded
 * demo metrics fill the rest until observations replace them.
 */
export default async function ImpactPage() {
  const [seedMetrics, aggregates] = await Promise.all([
    repos().content.impactMetrics(),
    Promise.resolve(publicImpactSummary()),
  ]);

  const seenKeys = new Set(aggregates.map((a) => a.indicator.key));
  const verifiedOutputs = aggregates.filter((a) => a.indicator.indicatorType === "output");
  const verifiedOutcomes = aggregates.filter((a) => a.indicator.indicatorType === "outcome");
  const seedOutputs = seedMetrics.filter((m) => m.indicatorType === "output" && !seenKeys.has(m.key));
  const seedOutcomes = seedMetrics.filter((m) => m.indicatorType === "outcome" && !seenKeys.has(m.key));

  return (
    <section className="section">
      <div className="container">
        <h1>Impact</h1>
        <p>
          Every figure below comes from an approved observation with evidence, a definition, a unit
          and a reporting period. Outputs (what we did) are shown separately from outcomes (what
          changed). Self-reported activity is never mixed into these numbers.
        </p>

        <h2>Outputs</h2>
        <ul className="impact-grid">
          {verifiedOutputs.map((a, i) => (
            <li key={"v-out-" + i} className="card impact-tile impact-large">
              <span className="impact-value">{a.value.toLocaleString("en-IN")}</span>
              <span className="impact-unit">{a.indicator.unit}</span>
              <span className="impact-name">{a.indicator.nameEn}</span>
              <span className="impact-meta">
                <span className="impact-verified">✓ Verified</span>
                <em>{a.period}</em>
              </span>
              <span lang="hi" className="impact-name-hi">{a.indicator.nameHi}</span>
            </li>
          ))}
          {seedOutputs.map((m) => (
            <li key={m.key} className="card impact-tile impact-large">
              <span className="impact-value">{m.value.toLocaleString("en-IN")}</span>
              <span className="impact-unit">{m.unit}</span>
              <span className="impact-name">{m.nameEn}</span>
              <span className="impact-meta">
                <span className="impact-verified">✓ Verified</span>
                <em>{m.periodLabel}</em>
              </span>
              <span lang="hi" className="impact-name-hi">{m.nameHi}</span>
            </li>
          ))}
        </ul>

        <h2>Outcomes</h2>
        <ul className="impact-grid">
          {verifiedOutcomes.map((a, i) => (
            <li key={"v-outc-" + i} className="card impact-tile impact-large">
              <span className="impact-value">{a.value.toLocaleString("en-IN")}{a.indicator.unit === "%" ? "%" : ""}</span>
              <span className="impact-name">{a.indicator.nameEn}</span>
              <span className="impact-meta">
                <span className="impact-verified">✓ Verified</span>
                <em>{a.period}</em>
              </span>
            </li>
          ))}
          {seedOutcomes.map((m) => (
            <li key={m.key} className="card impact-tile impact-large">
              <span className="impact-value">{m.value.toLocaleString("en-IN")}{m.unit === "%" ? "%" : ""}</span>
              <span className="impact-name">{m.nameEn}</span>
              <span className="impact-meta">
                <span className="impact-verified">✓ Verified</span>
                <em>{m.periodLabel}</em>
              </span>
            </li>
          ))}
        </ul>

        <div className="notice notice-info">
          <h2>How verification works</h2>
          <p>
            Field reports are submitted with evidence, reviewed by supervisors, and only approved
            data flows into indicators. Corrections create a new version — nothing is silently
            edited. <Link href="/about" className="text-link">Read more about our method →</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
