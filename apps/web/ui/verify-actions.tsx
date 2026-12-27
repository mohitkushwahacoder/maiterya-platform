"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Observation verification decision (docs/16 §3.8): verify / reject. ── */

export function VerifyActions({ observationId }: { observationId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function decide(decision: "verify" | "reject") {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/v1/admin/observations?id=${observationId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: body?.error?.message ?? "Not allowed." });
      return;
    }
    setMsg({ ok: true, text: decision === "verify" ? "Verified — enters public aggregates." : "Rejected." });
    router.refresh();
  }

  return (
    <span className="queue-actions">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => decide("verify")} disabled={busy}>Verify</button>{" "}
      <button type="button" className="btn btn-danger btn-sm" onClick={() => decide("reject")} disabled={busy}>Reject</button>
      {msg ? <span className={msg.ok ? "text-small" : "form-error"} role="status">{msg.text}</span> : null}
    </span>
  );
}
