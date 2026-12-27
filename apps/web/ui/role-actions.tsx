"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Role grant/revoke row action (docs/16 §3.1): role select + reason + apply.
   Sensitive-role disjointness errors come back as plain guidance. ── */

const ROLES = [
  "volunteer", "donor", "field_worker", "district_coordinator", "state_coordinator",
  "programme_manager", "finance_manager", "content_editor", "content_reviewer",
  "partnership_manager", "safeguarding_officer", "admin", "super_admin",
];

export function RoleActions({ userId, current }: { userId: string; current: string[] }) {
  const router = useRouter();
  const [role, setRole] = useState(ROLES[0]!);
  const [mode, setMode] = useState<"grant" | "revoke">("grant");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/v1/admin/users/${userId}/roles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, mode, reason }),
    });
    const body = (await res.json().catch(() => null)) as
      | { roles?: string[]; error?: { message?: string } }
      | null;
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: body?.error?.message ?? "That change was not allowed." });
      return;
    }
    setMsg({ ok: true, text: `Roles now: ${(body?.roles ?? []).join(", ")}` });
    setReason("");
    router.refresh();
  }

  const held = current.includes(role);

  return (
    <form onSubmit={submit} className="queue-actions">
      <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
        {ROLES.map((r) => (
          <option key={r} value={r}>{r}{current.includes(r) ? " ✓" : ""}</option>
        ))}
      </select>
      <select value={mode} onChange={(e) => setMode(e.target.value as "grant" | "revoke")} aria-label="Grant or revoke">
        <option value="grant">Grant</option>
        <option value="revoke" disabled={!held}>Revoke</option>
      </select>
      <input
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (required, audit-logged)"
        maxLength={500}
        required
      />
      <button type="submit" className="btn btn-outline btn-sm" disabled={busy || reason.trim().length < 3}>
        {busy ? "…" : "Apply"}
      </button>
      {msg ? <span className={msg.ok ? "text-small" : "form-error"} role="status">{msg.text}</span> : null}
    </form>
  );
}
