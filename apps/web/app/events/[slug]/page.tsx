import { repos } from "@core/repos/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = (await repos().content.listUpcomingEvents()).find((e) => e.slug === slug);
  if (!event) notFound();

  return (
    <article className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/events">Events</Link> / {event.slug}</p>
        <h1>{event.title}</h1>
        <p lang="hi" className="text-small">{event.titleHi}</p>
        <p className="event-venue">{event.venue}</p>
        <p>
          {new Date(event.startsAt).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" })}
        </p>
        {event.capacity ? <p>Capacity: {event.capacity}</p> : null}

        <h2>Registration</h2>
        <p>
          Registration requires an account so we can confirm your place and notify you of changes
          (capacity is enforced server-side; duplicates are blocked).
        </p>
        <div className="hero-ctas">
          <Link href="/login" className="btn btn-primary">Login to register</Link>
          <Link href="/register" className="btn btn-secondary">Create an account</Link>
        </div>
      </div>
    </article>
  );
}
