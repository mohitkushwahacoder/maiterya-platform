import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@core/auth/session";
import { usersDb } from "@core/repos/platform";
import { SettingsForms } from "@ui/settings-forms";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const jar = await cookies();
  const token = jar.get("maiterya_session")?.value;
  const user = token
    ? await requireStaff(new Request("http://local", { headers: { cookie: `maiterya_session=${token}` } }))
    : null;
  if (!user) redirect("/login");

  const record = usersDb().get(user.id);

  return (
    <>
      <div className="ws-page-head">
        <div>
          <h1>Settings</h1>
          <p>Account, security and preferences for your workspace user.</p>
        </div>
      </div>

      <div className="grid-2">
        <div className="ws-panel">
          <h2>Account</h2>
          <table className="ws-table">
            <tbody>
              <tr><th scope="row">Name</th><td>{record?.name ?? user.id}</td></tr>
              <tr><th scope="row">Email</th><td>{record?.email ?? "—"}</td></tr>
              <tr><th scope="row">Roles</th><td>{(record?.roles ?? user.roles).join(", ")}</td></tr>
              <tr><th scope="row">Status</th><td>{record?.status ?? "active"}</td></tr>
              <tr><th scope="row">Scopes</th><td>{user.scopes.map((s) => s.type + (s.ref ? `:${s.ref}` : "")).join(", ") || "—"}</td></tr>
              <tr><th scope="row">MFA</th><td>{record?.mfa ? "Authenticator (TOTP) enabled" : "Not required for this role class"}</td></tr>
            </tbody>
          </table>
        </div>

        <div className="ws-panel">
          <h2>Preferences</h2>
          <SettingsForms
            preferredLanguage={record?.preferredLanguage ?? "en"}
            currentPasswordSet={Boolean(record?.email)}
          />
        </div>
      </div>

      <div className="ws-panel">
        <h2>Security posture</h2>
        <ul className="queue-list">
          <li>Sessions: opaque tokens, hashed at rest, 8-hour idle expiry, HTTP-only SameSite cookies.</li>
          <li>Passwords: scrypt with per-password salt; resets use single-use tokens that expire in 30 minutes.</li>
          <li>Admin & finance classes require TOTP multi-factor sign-in.</li>
          <li>Role changes take effect immediately (sessions re-resolve roles every request).</li>
          <li>All sensitive actions land in the audit trail (see Administration → Audit trail).</li>
        </ul>
      </div>
    </>
  );
}
