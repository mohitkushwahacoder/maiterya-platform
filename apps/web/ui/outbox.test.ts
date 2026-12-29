import { describe, it, expect } from "vitest";
import {
  enqueueOutbox,
  flushOutbox,
  memoryStore,
  outboxCount,
  type FieldReportPayload,
  type OutboxStore,
} from "./outbox";

/* ── Offline outbox (R5 PWA evaluation): queue/dedupe/flush semantics —
   the field-capture form keeps working with no network (docs/17 R5). ── */

const payload: FieldReportPayload = {
  projectId: "p-tree-belt",
  activityType: "plantation",
  stateId: "raj",
  districtId: "raj-jaipur",
  activityDate: "2026-12-20",
  attendanceAdults: 12,
  attendanceChildren: 30,
  volunteerHours: 6,
  narrative: "Twenty saplings planted with the school eco club.",
};

const okResponse = () =>
  new Response(JSON.stringify({ report: { id: "fr-new" } }), { status: 201 });

describe("enqueueOutbox", () => {
  it("queues a submission and persists it through the store", () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    expect(store.read()).toHaveLength(1);
    expect(store.read()[0]?.clientRef).toBe("ref-1");
    expect(store.read()[0]?.payload).toEqual(payload);
    expect(store.read()[0]?.attempts).toBe(0);
  });

  it("dedupes on clientRef (a double submit queues once)", () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    enqueueOutbox(store, "ref-1", payload);
    enqueueOutbox(store, "ref-2", { ...payload, narrative: "Second event." });
    expect(store.read()).toHaveLength(2);
    expect(outboxCount(store)).toBe(2);
  });
});

describe("flushOutbox", () => {
  it("sends every item FIFO and empties the store on success", async () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    enqueueOutbox(store, "ref-2", { ...payload, activityType: "cleanup" });
    const calls: string[] = [];
    const fetchFn = (async (_url: string, init?: RequestInit) => {
      calls.push(String(init?.body));
      return okResponse();
    }) as unknown as typeof fetch;

    const outcome = await flushOutbox(store, fetchFn);

    expect(outcome.sent).toEqual(["ref-1", "ref-2"]);
    expect(outcome.queued).toBe(0);
    expect(outcome.dropped).toEqual([]);
    expect(store.read()).toHaveLength(0);
    // FIFO: the plantation payload goes out first
    expect(JSON.parse(calls[0]!).activityType).toBe("plantation");
    expect(JSON.parse(calls[1]!).activityType).toBe("cleanup");
  });

  it("keeps the item and bumps attempts on a 5xx (transient)", async () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    const fetchFn = (async () => new Response("boom", { status: 503 })) as unknown as typeof fetch;

    const outcome = await flushOutbox(store, fetchFn);

    expect(outcome.sent).toEqual([]);
    expect(outcome.queued).toBe(1);
    expect(store.read()[0]?.attempts).toBe(1);
    expect(store.read()[0]?.payload.narrative).toBe(payload.narrative);
  });

  it("keeps the item on a network failure (offline)", async () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    const fetchFn = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;

    const outcome = await flushOutbox(store, fetchFn);

    expect(outcome.sent).toEqual([]);
    expect(outcome.queued).toBe(1);
    expect(outcome.dropped).toEqual([]);
  });

  it("drops a 4xx item and surfaces the server reason", async () => {
    const store = memoryStore();
    enqueueOutbox(store, "bad-scope", payload);
    const fetchFn = (async () =>
      new Response(
        JSON.stringify({ error: { code: "FORBIDDEN", message: "Your scope does not cover this state/district." } }),
        { status: 403 },
      )) as unknown as typeof fetch;

    const outcome = await flushOutbox(store, fetchFn);

    expect(outcome.sent).toEqual([]);
    expect(outcome.queued).toBe(0);
    expect(outcome.dropped).toEqual([
      { clientRef: "bad-scope", reason: "Your scope does not cover this state/district." },
    ]);
    expect(store.read()).toHaveLength(0);
  });

  it("keeps a 429 rate-limited item for a later flush", async () => {
    const store: OutboxStore = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    const fetchFn = (async () => new Response("slow down", { status: 429 })) as unknown as typeof fetch;

    const outcome = await flushOutbox(store, fetchFn);

    expect(outcome.sent).toEqual([]);
    expect(outcome.queued).toBe(1);
  });

  it("does not re-send items queued after a failed flush (partial progress)", async () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-ok", payload);
    enqueueOutbox(store, "ref-5xx", { ...payload, narrative: "second" });
    let call = 0;
    const fetchFn = (async () => {
      call += 1;
      return call === 1 ? okResponse() : new Response("boom", { status: 500 });
    }) as unknown as typeof fetch;

    const first = await flushOutbox(store, fetchFn);
    expect(first.sent).toEqual(["ref-ok"]);
    expect(first.queued).toBe(1);

    const second = await flushOutbox(store, (async () => okResponse()) as unknown as typeof fetch);
    expect(second.sent).toEqual(["ref-5xx"]);
    expect(second.queued).toBe(0);
  });

  it("coalesces concurrent flushes into one pass (double-submit guard)", async () => {
    const store = memoryStore();
    enqueueOutbox(store, "ref-1", payload);
    let posts = 0;
    const slowFetch = (async (_url: string, _init?: RequestInit) => {
      posts += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return okResponse();
    }) as unknown as typeof fetch;

    // the capture form and the outbox bar can both react to one `online`
    // event — both calls must share a single flush pass, one POST total
    const [a, b] = await Promise.all([
      flushOutbox(store, slowFetch),
      flushOutbox(store, slowFetch),
    ]);

    expect(posts).toBe(1);
    expect(a).toEqual(b);
    expect(a.sent).toEqual(["ref-1"]);
    expect(store.read()).toHaveLength(0);
  });
});
