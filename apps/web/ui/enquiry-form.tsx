"use client";

import { useState } from "react";

/* ── Routed enquiry form (FR-PART-001): type selects the internal queue ── */

export function EnquiryForm() {
  const [done, setDone] = useState(false);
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
      const res = await fetch("/api/v1/enquiries", {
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
        <p>Your message has been routed to the right team. Expect a reply within three working days.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="field">
        <label htmlFor="eq-type">This is about <span aria-hidden="true">*</span></label>
        <select id="eq-type" name="enquiryType" required defaultValue="general">
          <option value="general">General enquiry</option>
          <option value="school">School / institution partnership</option>
          <option value="institution">Institution partnership</option>
          <option value="csr">CSR / corporate partnership</option>
          <option value="media">Media</option>
          <option value="donation">Donation support</option>
        </select>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="eq-name">Your name <span aria-hidden="true">*</span></label>
          <input id="eq-name" name="fromName" required minLength={2} maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="eq-email">Email <span aria-hidden="true">*</span></label>
          <input id="eq-email" name="fromEmail" type="email" required />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="eq-org">Organisation (optional)</label>
          <input id="eq-org" name="organisation" maxLength={200} />
        </div>
        <div className="field">
          <label htmlFor="eq-phone">Phone (optional)</label>
          <input id="eq-phone" name="fromPhone" type="tel" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="eq-msg">Message <span aria-hidden="true">*</span></label>
        <textarea id="eq-msg" name="message" required minLength={20} maxLength={4000} rows={6} />
      </div>

      <div className="hp-field" aria-hidden="true">
        <label htmlFor="eq-website">Website</label>
        <input id="eq-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="checkbox-label">
        <input type="checkbox" name="consent" required />{" "}
        I agree to MAITERYA&apos;s privacy notice (consent version v1).
      </label>

      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
