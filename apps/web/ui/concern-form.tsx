"use client";

import { useState } from "react";

/* ── Environmental concern report form + ticket status check (FR-FLD-005) ── */

const STATES = [
  { id: "raj", name: "Rajasthan" },
  { id: "del", name: "Delhi" },
  { id: "up", name: "Uttar Pradesh" },
  { id: "kar", name: "Karnataka" },
  { id: "mah", name: "Maharashtra" },
];

export function ConcernForm() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload: Record<string, unknown> = Object.fromEntries(fd.entries());
    payload.consent = (fd.get("consent") === "on");
    payload.honeypot = (form.elements.namedItem("website") as HTMLInputElement | null)?.value ?? "";

    setPending(true);
    try {
      const res = await fetch("/api/v1/concerns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as
        | { ticketNo?: string; error?: { message?: string } }
        | null;
      if (res.ok && body?.ticketNo) {
        setDone(body.ticketNo);
      } else {
        setError(body?.error?.message ?? "Something went wrong — please try again.");
      }
    } catch {
      setError("Network error — please try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="card" role="status">
        <h2>Thank you</h2>
        <p>
          Your concern has been recorded. Ticket number: <strong>{done}</strong>. Save it to check
          the status later. Contact details are never published.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="field">
        <label htmlFor="cc-category">What is it about? <span aria-hidden="true">*</span></label>
        <select id="cc-category" name="category" required defaultValue="">
          <option value="" disabled>Select a category</option>
          <option value="waste">Waste dumping / littering</option>
          <option value="plastic">Plastic pollution</option>
          <option value="water_pollution">Water pollution</option>
          <option value="tree_cutting">Tree cutting</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="cc-desc">What did you see? <span aria-hidden="true">*</span></label>
        <textarea id="cc-desc" name="description" required minLength={20} maxLength={2000} rows={5} />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="cc-state">State <span aria-hidden="true">*</span></label>
          <select id="cc-state" name="stateId" required defaultValue="">
            <option value="" disabled>Select a state</option>
            {STATES.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="cc-observed">Date observed <span aria-hidden="true">*</span></label>
          <input id="cc-observed" name="observedOn" type="date" required />
        </div>
      </div>

      <div className="field">
        <label htmlFor="cc-locality">Locality / landmark (optional)</label>
        <input id="cc-locality" name="locality" maxLength={200} />
      </div>

      <div className="field">
        <label htmlFor="cc-email">Your email (optional — only for follow-up)</label>
        <input id="cc-email" name="contactEmail" type="email" />
      </div>

      <div className="hp-field" aria-hidden="true">
        <label htmlFor="cc-website">Website</label>
        <input id="cc-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="checkbox-label">
        <input type="checkbox" name="consent" required />{" "}
        I agree to MAITERYA&apos;s privacy notice (consent version v1).
      </label>

      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Submitting…" : "Submit concern"}
      </button>
    </form>
  );
}

export function ConcernStatusCheck() {
  const [ticket, setTicket] = useState("");
  const [result, setResult] = useState<string | null>(null);

  async function onCheck(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);
    if (!ticket.trim()) return;
    const res = await fetch(`/api/v1/concerns/${encodeURIComponent(ticket.trim())}`);
    const body = (await res.json().catch(() => null)) as
      | { status?: string; error?: { message?: string } }
      | null;
    if (res.ok && body?.status) {
      setResult(`Status for ${ticket.trim()}: ${body.status}`);
    } else {
      setResult(body?.error?.message ?? "Ticket not found.");
    }
  }

  return (
    <form onSubmit={onCheck} className="status-check">
      <div className="field-row">
        <div className="field">
          <label htmlFor="cc-ticket">Ticket number</label>
          <input
            id="cc-ticket"
            value={ticket}
            onChange={(e) => setTicket(e.target.value)}
            placeholder="ECD-2026-123456"
          />
        </div>
        <button type="submit" className="btn btn-secondary">Check status</button>
      </div>
      {result ? <p role="status" className="status-result">{result}</p> : null}
    </form>
  );
}
