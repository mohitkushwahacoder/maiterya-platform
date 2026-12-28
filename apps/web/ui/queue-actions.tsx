"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Shared server-action bar for admin queue rows: status select + note +
   submit, wired to a POST endpoint. Keeps queue pages small and consistent. ── */

export function QueueActions({
  endpoint,
  id,
  current,
  options,
  placeholder = "Optional note for the trail…",
  bodyKey = "status",
}: {
  endpoint: string;
  id: string;
  current?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  /** volunteer review posts { action }, concern/status queues post { status } */
  bodyKey?: "status" | "action";
}) {
  const router = useRouter();
  const [status, setStatus] = useState(options[0]?.value ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch(`${endpoint}?id=${encodeURIComponent(id)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyKey === "action" ? { action: status, note } : { status, note }),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: body?.error?.message ?? "That action was not allowed." });
      return;
    }
    setMsg({ ok: true, text: `Moved to ${options.find((o) => o.value === status)?.label ?? status}.` });
    setNote("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="queue-actions">
      <label className="sr-only-label" htmlFor={`qa-${id}`}>Next status</label>
      <select id={`qa-${id}`} value={status} onChange={(e) => setStatus(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={placeholder}
        maxLength={2000}
      />
      <button type="submit" className="btn btn-outline btn-sm" disabled={busy}>
        {busy ? "…" : "Apply"}
      </button>
      {msg ? (
        <span className={msg.ok ? "text-small" : "form-error"} role="status">
          {msg.text}
        </span>
      ) : null}
    </form>
  );
}
