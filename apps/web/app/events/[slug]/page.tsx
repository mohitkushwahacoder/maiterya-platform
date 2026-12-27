import { repos } from "@core/repos/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventRegisterButton } from "@ui/event-register-button";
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
        {event.capacity ? <p>Capacity: {event.capacity} (enforced server-side)</p> : null}

        <h2>Registration</h2>
        <p>
          Registration requires an account so we can confirm your place and notify you of changes.
          Capacity is enforced server-side and duplicates are blocked.
        </p>
        <EventRegisterButton slug={event.slug} />
        <p className="text-small">
          No account yet? <Link href="/get-involved/volunteer" className="text-link">Apply to volunteer</Link> —
          accounts follow approval.
        </p>
      </div>
    </article>
  );
}
