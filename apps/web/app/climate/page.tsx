import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Climate Action",
  description:
    "MAITERYA's climate work: plantation, waste and water conservation, clean-up campaigns, and environmental education.",
};

const WORK_STREAMS = [
  {
    title: "Plantation & green cover",
    body: "Native-species plantation with follow-up survival checks at defined intervals — because a sapling that dies is not impact.",
  },
  {
    title: "Waste & clean-up drives",
    body: "Community clean-ups with waste weighed, segregated and handed to authorised recyclers — tracked in field reports.",
  },
  {
    title: "Water conservation",
    body: "Local water bodies and recharge work with community maintenance agreements.",
  },
  {
    title: "Environmental education",
    body: "Sessions in schools and communities, in English and Hindi, with follow-up awareness measures.",
  },
];

export default function ClimatePage() {
  return (
    <>
      <section className="hero hero-compact">
        <div className="container">
          <h1>Climate Action</h1>
          <p>
            Practical, measurable environmental work: plantation with survival checks, clean-ups with
            counted waste, and education that changes behaviour.
          </p>
          <div className="hero-ctas">
            <Link href="/projects?mission=climate" className="btn btn-primary">Climate projects</Link>
            <Link href="/events" className="btn btn-secondary">Join an event</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid-2">
          {WORK_STREAMS.map((w) => (
            <article key={w.title} className="card">
              <h2>{w.title}</h2>
              <p>{w.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="notice notice-info">
            <h2>See something that needs attention?</h2>
            <p>
              Report an environmental concern — waste dumping, tree cutting, water pollution — and
              our team reviews and routes it.{" "}
              <Link href="/concerns" className="text-link">Report a concern →</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
