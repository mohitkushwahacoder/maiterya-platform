/* ── Offline outbox — R5 "PWA offline evaluation for field data capture"
   (docs/17 R5). Field staff in low-connectivity districts capture reports
   with no network: the form queues the submission locally (localStorage) and
   flushes it to POST /api/v1/field-reports when connectivity returns.

   Pure logic behind a storage seam so vitest covers it without a DOM; the
   browser adapter lives at the bottom.

   Semantics:
   - one item per clientRef (enqueue dedupes);
   - flush POSTs FIFO: 2xx sends it, 5xx/429/network-error keep it for a
     later flush (attempts++), 4xx drops it (the payload was rejected —
     the reason surfaces to the reporter);
   - evaluation limitation (docs/17 status note): create has no server-side
     idempotency key yet, so a retry after a lost-but-successful response
     can double-create; the donation-order idempotencyKey pattern is the
     production follow-up. ── */

export interface FieldReportPayload {
  projectId: string;
  activityType: string;
  stateId: string;
  districtId: string;
  activityDate: string;
  attendanceAdults: number;
  attendanceChildren: number;
  volunteerHours?: number;
  narrative: string;
}

export interface OutboxItem {
  clientRef: string;
  payload: FieldReportPayload;
  queuedAt: string;
  attempts: number;
}

export interface OutboxStore {
  read(): OutboxItem[];
  write(items: OutboxItem[]): void;
}

/** Queue a submission; a repeated clientRef (e.g. double tap) does not queue twice. */
export function enqueueOutbox(
  store: OutboxStore,
  clientRef: string,
  payload: FieldReportPayload,
): OutboxItem[] {
  const items = store.read();
  if (items.some((i) => i.clientRef === clientRef)) return items;
  const next: OutboxItem[] = [
    ...items,
    { clientRef, payload, queuedAt: new Date().toISOString(), attempts: 0 },
  ];
  store.write(next);
  return next;
}

export interface FlushOutcome {
  /** clientRefs the server accepted. */
  sent: string[];
  /** clientRefs terminally rejected (4xx) with the surfaced reason. */
  dropped: { clientRef: string; reason: string }[];
  /** items still queued after this flush (kept for retry). */
  queued: number;
}

/* In-flight guard: several components (the capture form, the outbox status
   bar, a manual "submit now") can react to the same `online` event; without
   a shared in-flight promise each would read the same queued items and
   double-submit them. The guard lives on globalThis because dev-mode
   bundlers (Turbopack) can load this module in more than one chunk — a
   module-level variable would not be shared across instances. */
const flushGuard = globalThis as unknown as { __maiteryaOutboxFlush?: Promise<FlushOutcome> };

async function runFlush(store: OutboxStore, fetchFn: typeof fetch): Promise<FlushOutcome> {
  const items = store.read();
  const sent: string[] = [];
  const dropped: { clientRef: string; reason: string }[] = [];
  const remaining: OutboxItem[] = [];

  for (const item of items) {
    let keep = false;
    try {
      const res = await fetchFn("/api/v1/field-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      if (res.ok) {
        sent.push(item.clientRef);
      } else if (res.status >= 500 || res.status === 429) {
        keep = true; // transient — retry on a later flush
      } else {
        const body = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        dropped.push({
          clientRef: item.clientRef,
          reason: body?.error?.message ?? `Rejected by the server (${res.status}).`,
        });
      }
    } catch {
      keep = true; // network down — retry when connectivity returns
    }
    if (keep) remaining.push({ ...item, attempts: item.attempts + 1 });
  }

  store.write(remaining);
  return { sent, dropped, queued: remaining.length };
}

/** POST every queued item; remove what the server accepted, keep transient
 * failures, drop 4xx with the reason. Concurrent calls — even from another
 * copy of this module — coalesce into the running pass (double-submit guard). */
export function flushOutbox(store: OutboxStore, fetchFn: typeof fetch): Promise<FlushOutcome> {
  if (flushGuard.__maiteryaOutboxFlush) return flushGuard.__maiteryaOutboxFlush;
  flushGuard.__maiteryaOutboxFlush = runFlush(store, fetchFn).finally(() => {
    flushGuard.__maiteryaOutboxFlush = undefined;
  });
  return flushGuard.__maiteryaOutboxFlush;
}

/** In-memory store: tests, and the fallback when localStorage is unavailable. */
export function memoryStore(): OutboxStore {
  let items: OutboxItem[] = [];
  return {
    read: () => items,
    write: (next) => {
      items = next;
    },
  };
}

export const OUTBOX_KEY = "maiterya.outbox.v1";

/** localStorage-backed store (browser). Degrades to memory when storage is
 * blocked (private mode) or full. */
export function browserStore(): OutboxStore {
  try {
    if (typeof window === "undefined" || !window.localStorage) return memoryStore();
  } catch {
    return memoryStore();
  }
  return {
    read: () => {
      try {
        return JSON.parse(window.localStorage.getItem(OUTBOX_KEY) ?? "[]") as OutboxItem[];
      } catch {
        return [];
      }
    },
    write: (items) => {
      try {
        window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
      } catch {
        /* full/unavailable — the queue lives in memory for this session */
      }
    },
  };
}

/** Count queued submissions without a flush (badge display). */
export function outboxCount(store: OutboxStore): number {
  return store.read().length;
}
