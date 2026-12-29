"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { browserStore, flushOutbox, outboxCount } from "@ui/outbox";

/* ── Offline indicator + outbox control for the field-report surfaces
   (R5 PWA evaluation): shows connectivity, how many reports are queued on
   this device, and submits them on demand or automatically on reconnect. ── */

export function OutboxStatus() {
  const router = useRouter();
  const store = browserStore();
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const recount = () => setQueued(outboxCount(store));

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    recount();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    // the capture form announces queue changes so the count stays live
    window.addEventListener("maiterya:outbox", recount);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("maiterya:outbox", recount);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = useCallback(async () => {
    const outcome = await flushOutbox(store, fetch);
    setQueued(outboxCount(store));
    setOnline(navigator.onLine);
    if (outcome.sent.length > 0) router.refresh();
    if (outcome.dropped.length > 0) {
      setNote(`Rejected when submitting: ${outcome.dropped[0]?.reason ?? "server rejected the payload."}`);
    } else if (outcome.sent.length > 0) {
      setNote(`${outcome.sent.length} queued report${outcome.sent.length === 1 ? "" : "s"} submitted.`);
    } else {
      setNote(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // auto-flush when connectivity returns
  useEffect(() => {
    const onOnline = () => {
      void flush();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="text-small"
      role="status"
      style={{
        display: "flex",
        gap: "0.75rem",
        alignItems: "center",
        flexWrap: "wrap",
        border: "1px solid var(--color-line)",
        borderRadius: "0.5rem",
        padding: "0.5rem 0.75rem",
      }}
    >
      <span className={`status-chip ${online ? "status-approved" : "status-neutral"}`}>
        {online ? "online" : "offline"}
      </span>
      <span>
        {queued === 0
          ? "Nothing queued on this device."
          : `${queued} report${queued === 1 ? "" : "s"} queued on this device.`}
      </span>
      {queued > 0 && online ? (
        <button type="button" className="btn btn-outline btn-sm" onClick={() => void flush()}>
          Submit queued now
        </button>
      ) : null}
      {note ? <span>{note}</span> : null}
    </div>
  );
}
