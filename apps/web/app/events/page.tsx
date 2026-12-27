import { repos } from "@core/repos/demo";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Events" };

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const events = await repos().content.listUpcomingEvents();
  return (
    <section className="section">
      <div className="container">
        <h1>Events</h1>
        <p>Upcoming field activities, workshops and drives. Registration needs an account; browsing never does.</p>
        {events.length === 0 ? (
          <p className="empty-state">No upcoming events right now — check back soon.</p>
        ) : (
          <ul className="event-list">
            {events.map((e) => (
              <li key={e.id} className="card event-row">
                <div className="event-date">
                  <span className="event-day">
                    {new Date(e.startsAt).toLocaleDateString("en-IN", { day: "numeric" })}
                  </span>
                  <span className="event-month">
                    {new Date(e.startsAt).toLocaleDateString("en-IN", { month: "short" })}
                  </span>
                </div>
                <div className="event-body">
                  <h2>{e.title}</h2>
                  <p className="event-venue">{e.venue}</p>
                  {e.capacity ? <p className="event-capacity">Capacity: {e.capacity}</p> : null}
                  <Link href={`/events/${e.slug}`} className="text-link">Details & registration →</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
