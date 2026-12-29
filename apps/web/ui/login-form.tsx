"use client";

import { useState } from "react";

/* ── Staff login (FR-AUTH-003/006): step 1 password, step 2 MFA for admin-class ── */

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needsMfa, setNeedsMfa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = (await res.json().catch(() => null)) as
        | { mfaRequired?: boolean; error?: { message?: string } }
        | null;
      if (res.ok && body?.mfaRequired) {
        setNeedsMfa(true);
      } else if (res.ok) {
        window.location.href = "/app";
      } else {
        setError(body?.error?.message ?? "Login failed.");
      }
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  async function submitMfa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/v1/auth/login-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, totp }),
      });
      const body = (await res.json().catch(() => null)) as
        | { userId?: string; error?: string }
        | null;
      if (res.ok && body?.userId) {
        window.location.href = "/app";
      } else {
        setError(
          body?.error === "mfa_invalid"
            ? "That code is not valid — check your authenticator and retry."
            : "Login failed.",
        );
      }
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  if (needsMfa) {
    return (
      <form onSubmit={submitMfa}>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <p>Enter the 6-digit code from your authenticator app.</p>
        <div className="field">
          <label htmlFor="lf-totp">Authenticator code</label>
          <input
            id="lf-totp" value={totp} onChange={(e) => setTotp(e.target.value)}
            inputMode="numeric" pattern="\d{6}" maxLength={6} required autoFocus
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Verifying…" : "Verify & log in"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submit}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="field">
        <label htmlFor="lf-email">Email</label>
        <input
          id="lf-email" type="email" required value={email}
          onChange={(e) => setEmail(e.target.value)} autoComplete="email"
        />
      </div>
      <div className="field">
        <label htmlFor="lf-pass">Password</label>
        <input
          id="lf-pass" type="password" required value={password}
          onChange={(e) => setPassword(e.target.value)} autoComplete="current-password"
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-small">
        <a href="/login/forgot" className="text-link">Forgot password?</a>
      </p>
      <p className="text-small text-muted">
        Accounts are for volunteers, donors and staff. Browsing the site never requires an account.
      </p>
    </form>
  );
}
