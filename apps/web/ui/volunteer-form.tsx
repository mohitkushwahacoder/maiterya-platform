"use client";

import { useState } from "react";

/* ── Public volunteer application form (FR-VOL-001: honeypot + consent version recorded) ── */

const INTERESTS = [
  { value: "plantation", label: "Plantation" },
  { value: "cleanup", label: "Clean-up drives" },
  { value: "climate", label: "Climate awareness" },
  { value: "child_rights", label: "Child rights" },
  { value: "education", label: "Education programmes" },
] as const;

const STATES = [
  { id: "raj", name: "Rajasthan" },
  { id: "del", name: "Delhi" },
  { id: "up", name: "Uttar Pradesh" },
  { id: "kar", name: "Karnataka" },
  { id: "mah", name: "Maharashtra" },
];

export function VolunteerForm() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const payload: Record<string, unknown> = Object.fromEntries(form.entries());

    // unchecked-by-default interests (multi-select via named checkboxes)
    payload.interests = form.getAll("interests").filter(Boolean);
    payload.cocAccepted = form.get("cocAccepted") === "on";
    payload.consent = form.get("consent") === "on";
    payload.honeypot = form.get("website") ?? "";

    setPending(true);
    try {
      const res = await fetch("/api/v1/volunteers/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setDone(true);
      } else {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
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
          We have received your application. Our team reviews applications and you will hear back
          by email. If your application is approved, you&apos;ll get an invitation to create your
          volunteer account.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate={false}>
      {error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : null}

      <div className="field">
        <label htmlFor="va-name">Full name <span aria-hidden="true">*</span></label>
        <input id="va-name" name="name" required minLength={2} maxLength={120} autoComplete="name" />
      </div>

      <div className="field">
        <label htmlFor="va-email">Email <span aria-hidden="true">*</span></label>
        <input id="va-email" name="email" type="email" required autoComplete="email" />
      </div>

      <div className="field">
        <label htmlFor="va-phone">Phone (optional)</label>
        <input id="va-phone" name="phone" type="tel" autoComplete="tel" pattern="[0-9+\-\s]{6,20}" />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="va-state">State <span aria-hidden="true">*</span></label>
          <select id="va-state" name="stateId" required defaultValue="">
            <option value="" disabled>Select a state</option>
            {STATES.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="va-city">City / town (optional)</label>
          <input id="va-city" name="city" maxLength={120} />
        </div>
      </div>

      <fieldset className="field">
        <legend>Areas of interest <span aria-hidden="true">*</span></legend>
        {INTERESTS.map((i) => (
          <label key={i.value} className="checkbox-label">
            <input type="checkbox" name="interests" value={i.value} /> {i.label}
          </label>
        ))}
      </fieldset>

      <div className="field-row">
        <div className="field">
          <label htmlFor="va-availability">Availability <span aria-hidden="true">*</span></label>
          <select id="va-availability" name="availability" required defaultValue="weekends">
            <option value="weekends">Weekends</option>
            <option value="weekdays">Weekdays</option>
            <option value="evenings">Evenings</option>
            <option value="flexible">Flexible</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="va-mode">Preferred mode <span aria-hidden="true">*</span></label>
          <select id="va-mode" name="preferredMode" required defaultValue="field">
            <option value="field">Field activities</option>
            <option value="online">Remote / online</option>
            <option value="both">Both</option>
          </select>
        </div>
      </div>

      {/* honeypot: hidden from users, must stay empty (docs/06 §5.1) */}
      <div className="hp-field" aria-hidden="true">
        <label htmlFor="va-website">Website</label>
        <input id="va-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="checkbox-label">
        <input type="checkbox" name="cocAccepted" required /> I accept the volunteer code of conduct.
      </label>
      <label className="checkbox-label">
        <input type="checkbox" name="consent" required />{" "}
        I agree to MAITERYA&apos;s privacy notice and understand how my information will be used
        (consent version v1).
      </label>

      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Submitting…" : "Submit application"}
      </button>
    </form>
  );
}
