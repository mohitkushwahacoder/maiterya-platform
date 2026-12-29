"use client";

import Link from "next/link";
import { useState } from "react";

/* ── Reset password: consumes the expiring single-use token. ── */

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/v1/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const body = (await res.json().catch(() => null)) as
        | { reset?: boolean; error?: { message?: string } }
        | null;
      if (res.ok && body?.reset) {
        setDone(true);
      } else {
        setError(body?.error?.message ?? "Reset failed.");
      }
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <div>
        <p className="form-error" role="alert">This link is missing its token. Request a new reset link.</p>
        <p className="text-small">
          <Link href="/login/forgot" className="text-link">Request a new link →</Link>
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div>
        <p className="msg-ok" role="status">Password updated.</p>
        <p>All previous sessions for this account were signed out.</p>
        <p>
          <Link href="/login" className="btn btn-primary">Sign in with your new password</Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="field">
        <label htmlFor="rp-pass">New password</label>
        <input
          id="rp-pass" type="password" required minLength={12} value={password}
          onChange={(e) => setPassword(e.target.value)} autoComplete="new-password"
        />
        <p className="help-text">At least 12 characters.</p>
      </div>
      <div className="field">
        <label htmlFor="rp-confirm">Confirm new password</label>
        <input
          id="rp-confirm" type="password" required minLength={12} value={confirm}
          onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password"
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Updating…" : "Set new password"}
      </button>
    </form>
  );
}
