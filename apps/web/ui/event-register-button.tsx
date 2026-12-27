"use client";

import { useState } from "react";

/** Event registration button (FR-EVT-002): posts to the session-gated API, shows result inline. */
export function EventRegisterButton({ slug, closed }: { slug: string; closed?: boolean }) {
  const [status, setStatus] = useState<"idle" | "pending" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  if (closed) {
    return <p className="text-small text-muted">Registration for this event is closed or it has already taken place.</p>;
  }

  async function register() {
    setStatus("pending");
    setMessage(null);
    try {
      const res = await fetch("/api/v1/events/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const body = (await res.json().catch(() => null)) as
        | { registrationId?: string; error?: { code?: string; message?: string } }
        | null;
      if (res.ok && body?.registrationId) {
        setStatus("done");
        setMessage("You are registered — see it under My registrations.");
      } else {
        setStatus("error");
        setMessage(body?.error?.message ?? "Could not register — please try again.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error — please try again.");
    }
  }

  return (
    <div className="mt-4">
      <button type="button" className="btn btn-primary" onClick={register} disabled={status === "pending" || status === "done"}>
        {status === "pending" ? "Registering…" : status === "done" ? "Registered ✓" : "Register for this event"}
      </button>
      {message ? (
        <p className={status === "error" ? "form-error" : "text-small"} role="status" style={{ marginTop: "0.6rem" }}>
          {message}
        </p>
      ) : null}
      {status === "error" && (message?.includes("Login")) ? (
        <p className="text-small">
          <a href="/login" className="text-link">Login here</a> — browsing never requires an account, registration does.
        </p>
      ) : null}
    </div>
  );
}
