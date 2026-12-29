"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Settings forms: language preference + password change (real API calls,
   inline validation, no alert()). ── */

type Toast = { kind: "ok" | "err"; text: string } | null;

export function SettingsForms({
  preferredLanguage,
  currentPasswordSet,
}: {
  preferredLanguage: "en" | "hi";
  currentPasswordSet: boolean;
}) {
  const router = useRouter();
  const [lang, setLang] = useState<"en" | "hi">(preferredLanguage);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  function flash(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4200);
  }

  async function saveLanguage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/v1/users/me/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLanguage: lang }),
      });
      if (res.ok) {
        flash("ok", "Preference saved.");
        router.refresh();
      } else {
        flash("err", "Could not save preference.");
      }
    } catch {
      flash("err", "Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const current = String(fd.get("current") ?? "");
    const next = String(fd.get("next") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    if (next !== confirm) {
      flash("err", "The new passwords do not match.");
      return;
    }
    if (next.length < 12) {
      flash("err", "New password must be at least 12 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const data = (await res.json().catch(() => null)) as { changed?: boolean; error?: { message?: string } } | null;
      if (res.ok && data?.changed) {
        flash("ok", "Password changed.");
        (e.target as HTMLFormElement).reset();
      } else {
        flash("err", data?.error?.message ?? "Change failed.");
      }
    } catch {
      flash("err", "Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <form onSubmit={saveLanguage}>
        <div className="field">
          <label htmlFor="stf-lang">Interface language</label>
          <select id="stf-lang" value={lang} onChange={(e) => setLang(e.target.value as "en" | "hi")}>
            <option value="en">English</option>
            <option value="hi">हिंदी (Hindi)</option>
          </select>
          <p className="help-text">Public-site language mirrors this preference where available.</p>
        </div>
        <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
          {busy ? "Saving…" : "Save preference"}
        </button>
      </form>

      <hr style={{ margin: "1.25rem 0", border: 0, borderTop: "1px solid var(--color-line)" }} />

      <h2 style={{ fontSize: "1.05rem", margin: "0 0 0.6rem" }}>Change password</h2>
      <form onSubmit={changePassword}>
        {currentPasswordSet ? (
          <div className="field">
            <label htmlFor="stf-current">Current password</label>
            <input id="stf-current" name="current" type="password" required autoComplete="current-password" />
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="stf-next">New password</label>
          <input id="stf-next" name="next" type="password" required minLength={12} autoComplete="new-password" />
          <p className="help-text">At least 12 characters.</p>
        </div>
        <div className="field">
          <label htmlFor="stf-confirm">Confirm new password</label>
          <input id="stf-confirm" name="confirm" type="password" required minLength={12} autoComplete="new-password" />
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? "Changing…" : "Change password"}
        </button>
      </form>

      {toast ? (
        <div className="ws-toast" role="status" style={{ background: toast.kind === "err" ? "var(--color-status-danger)" : "var(--color-ink)" }}>
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
