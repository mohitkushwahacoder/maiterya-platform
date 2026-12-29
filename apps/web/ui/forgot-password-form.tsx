"use client";

import Link from "next/link";
import { useState } from "react";

/* ── Forgot password (FR-AUTH-004): requests an expiring reset token.
   In DEMO_MODE the sandbox returns the reset link inline (no SMTP yet). ── */

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [demoUrl, setDemoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/v1/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await res.json().catch(() => null)) as
        | { message?: string; demoResetUrl?: string; error?: { message?: string } }
        | null;
      if (res.ok) {
        setSent(true);
        setDemoUrl(body?.demoResetUrl ?? null);
      } else {
        setError(body?.error?.message ?? "Could not send the reset link.");
      }
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div>
        <p className="msg-ok" role="status">Reset link requested.</p>
        <p>
          If an account exists for that email, a reset link has been sent — it expires in 30 minutes
          and can be used once.
        </p>
        {demoUrl ? (
          <p className="card" style={{ padding: "0.9rem 1rem", marginTop: "0.75rem" }}>
            <strong>Demo environment:</strong> no email is actually sent in this sandbox, so use
            this link:{" "}
            <Link href={demoUrl} className="text-link">Open reset page →</Link>
          </p>
        ) : null}
        <p className="text-small">
          <Link href="/login" className="text-link">← Back to sign in</Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="field">
        <label htmlFor="fp-email">Email</label>
        <input
          id="fp-email" type="email" required value={email}
          onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
      <p className="text-small text-muted">
        We never reveal whether an email has an account.
      </p>
    </form>
  );
}
