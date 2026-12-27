import { requireStaff } from "@core/auth/session";
import { repos } from "@core/repos/demo";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My Registrations" };
export const dynamic = "force-dynamic";

/** /app/my-registrations — a user's own event/campaign registrations (blueprint §2.3). */
export default async function MyRegistrationsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const req = new Request("http://local", {
    headers: token ? { cookie: `maiterya_session=${token}` } : {},
  });
  const user = await requireStaff(req);
  if (!user) redirect("/login");

  const [registrations, upcoming] = await Promise.all([
    repos().eventRegistrations.listForUser(user.id),
    repos().content.listUpcomingEvents(),
  ]);

  return (
    <section className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/app">Workspace</Link> / My registrations</p>
        <h1>My registrations</h1>
        <p className="text-small">
          Event and campaign registrations under your account. Only you (and authorised staff) can see this list.
        </p>

        {registrations.length === 0 ? (
          <div className="empty-state">
            <p>You have no registrations yet.</p>
            <p>
              <Link href="/events" className="text-link">Browse upcoming events →</Link>
            </p>
          </div>
        ) : (
          <ul className="event-list">
            {registrations.map((r) => {
              const event = upcoming.find((e) => e.id === r.eventId);
              return (
                <li key={r.id} className="card event-row">
                  <div className="event-date">
                    <span className="event-day">
                      {event ? new Date(event.startsAt).toLocaleDateString("en-IN", { day: "numeric" }) : "—"}
                    </span>
                    <span className="event-month">
                      {event ? new Date(event.startsAt).toLocaleDateString("en-IN", { month: "short" }) : ""}
                    </span>
                  </div>
                  <div className="event-body">
                    <h2>{event?.title ?? r.eventSlug}</h2>
                    {event ? <p className="event-venue">{event.venue}</p> : (
                      <p className="event-venue">This event is no longer listed as upcoming.</p>
                    )}
                    <p className="text-small">
                      Registered {new Date(r.registeredAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                    <span className="status-chip status-ok">confirmed</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
