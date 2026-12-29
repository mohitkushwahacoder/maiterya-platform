import { cookies } from "next/headers";
import { requireStaff } from "@core/auth/session";
import { listNotifications, usersDb } from "@core/repos/platform";
import { NotificationsActions } from "@ui/notifications-actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Communications" };
export const dynamic = "force-dynamic";

/* ── Notification centre (P1): real persisted notifications per user,
   mark-all-read hits the API; nothing is decorative. ── */

export default async function CommunicationsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) return null;

  const notifications = listNotifications(user.id);
  const unread = notifications.filter((n) => !n.read).length;
  const record = usersDb().get(user.id);

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Communications</h1>
          <p>Your notification centre — approvals, receipts, certificates and workflow messages land here.</p>
        </div>
        <NotificationsActions unread={unread} />
      </div>

      {notifications.length === 0 ? (
        <p className="ws-empty">Nothing yet — notifications appear as workflows you take part in complete.</p>
      ) : (
        <div className="ws-panel" style={{ padding: 0 }}>
          <table className="ws-table">
            <thead><tr><th>When</th><th>Kind</th><th>Message</th><th>Status</th></tr></thead>
            <tbody>
              {notifications.map((n) => (
                <tr key={n.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{n.at.slice(0, 16).replace("T", " ")}</td>
                  <td><code>{n.kind}</code></td>
                  <td><strong>{n.title}</strong> — {n.body}</td>
                  <td>{n.read ? "read" : <span className="status-chip status-warn">unread</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="ws-panel">
        <h2>Delivery channels</h2>
        <p className="text-small text-muted" style={{ marginTop: 0 }}>
          In-app notifications are live. Email/SMS delivery is an external integration (provider credentials pending);
          the outbox queue already persists messages for the gateway so wiring a provider needs no schema change.
        </p>
        {record ? (
          <p className="text-small">
            Account: <strong>{record.email}</strong> · language {record.preferredLanguage.toUpperCase()}
          </p>
        ) : null}
      </div>
    </>
  );
}
