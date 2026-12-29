"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Notification actions: mark-all-read (real API call). ── */

export function NotificationsActions({ unread }: { unread: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function markAllRead() {
    setBusy(true);
    try {
      await fetch("/api/v1/users/me", { method: "POST" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (unread === 0) {
    return <span className="text-small text-muted">All read</span>;
  }
  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={markAllRead} disabled={busy}>
      {busy ? "Marking…" : `Mark ${unread} as read`}
    </button>
  );
}
