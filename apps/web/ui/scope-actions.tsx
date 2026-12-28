"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GEO_STATES, GEO_DISTRICTS, getState, getDistrict } from "@core/domain/geo";

/* ── Coordinator scope assignment (R5): scope type + geography select +
   reason + apply, wired to POST /api/v1/admin/users/:id/scopes. Only
   super admins may assign a global scope (enforced server-side too). ── */

export function ScopeActions({
  userId,
  current,
  isSuper,
}: {
  userId: string;
  current: { type: string; ref?: string }[];
  isSuper: boolean;
}) {
  const router = useRouter();
  const [type, setType] = useState<"state" | "district" | "global">("state");
  const [ref, setRef] = useState("raj");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const scopeLabel = (s: { type: string; ref?: string }): string => {
    if (s.type === "global") return "Global (all geography)";
    if (s.type === "state") return `State: ${getState(s.ref ?? "")?.nameEn ?? s.ref}`;
    if (s.type === "district") return `District: ${getDistrict(s.ref ?? "")?.nameEn ?? s.ref}`;
    return `Project: ${s.ref}`;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const scopes = type === "global" ? [{ type: "global" }] : [{ type, ref }];
    const res = await fetch(`/api/v1/admin/users/${userId}/scopes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scopes, reason }),
    });
    const body = (await res.json().catch(() => null)) as
      | { scopes?: { type: string; ref?: string }[]; error?: { message?: string } }
      | null;
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: body?.error?.message ?? "That scope change was not allowed." });
      return;
    }
    setMsg({ ok: true, text: `Scope now: ${(body?.scopes ?? []).map(scopeLabel).join(" + ") || "none"}` });
    setReason("");
    router.refresh();
  }

  return (
    <div className="scope-actions">
      <p className="text-small text-muted" style={{ margin: "0 0 0.25rem" }}>
        Scope: {current.length ? current.map(scopeLabel).join(" + ") : "none"}
      </p>
      <form onSubmit={submit} className="queue-actions">
        <label className="sr-only-label" htmlFor={`sa-${userId}`}>Scope type</label>
        <select
          id={`sa-${userId}`}
          value={type}
          onChange={(e) => {
            const next = e.target.value as typeof type;
            setType(next);
            if (next === "state") setRef("raj");
            if (next === "district") setRef("raj-jaipur");
          }}
          aria-label="Scope type"
        >
          <option value="state">State scope</option>
          <option value="district">District scope</option>
          {isSuper ? <option value="global">Global (super admin)</option> : null}
        </select>
        {type === "state" ? (
          <select value={ref} onChange={(e) => setRef(e.target.value)} aria-label="State">
            {GEO_STATES.map((s) => (
              <option key={s.id} value={s.id}>{s.nameEn}</option>
            ))}
          </select>
        ) : null}
        {type === "district" ? (
          <select value={ref} onChange={(e) => setRef(e.target.value)} aria-label="District">
            {GEO_DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>{getState(d.stateId)?.nameEn} · {d.nameEn}</option>
            ))}
          </select>
        ) : null}
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reason (required, audit-logged)"
          maxLength={500}
          required
        />
        <button type="submit" className="btn btn-outline btn-sm" disabled={busy || reason.trim().length < 3}>
          {busy ? "…" : "Set scope"}
        </button>
      </form>
      {msg ? <span className={msg.ok ? "text-small" : "form-error"} role="status">{msg.text}</span> : null}
    </div>
  );
}
