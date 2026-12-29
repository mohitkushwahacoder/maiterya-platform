"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Campaigns manager: create + lifecycle (draft → review → approved →
   active → completed) with progress (done/target) from real aggregates. ── */

export interface CampaignRow {
  id: string;
  code: string;
  slug: string;
  title: string;
  missionArea: "climate" | "child_rights";
  stateName: string;
  status: string;
  startsOn: string;
  endsOn: string | null;
  target: number;
  done: number;
  unit: string;
}

const TRANSITIONS: Record<string, string[]> = {
  draft: ["in_review"],
  in_review: ["approved", "draft"],
  approved: ["active", "draft"],
  active: ["completed", "archived"],
  completed: ["archived"],
  archived: [],
};

const CHIP: Record<string, string> = {
  draft: "status-neutral", in_review: "status-warn", approved: "status-warn",
  active: "status-published", completed: "status-published", archived: "status-archived",
};

type Toast = { kind: "ok" | "err"; text: string } | null;

export function CampaignManager({
  initial,
  canManage,
  canPublish,
}: {
  initial: CampaignRow[];
  canManage: boolean;
  canPublish: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [toast, setToast] = useState<Toast>(null);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);

  function flash(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4200);
  }

  async function call(url: string, method: string, body: unknown): Promise<unknown | null> {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: { message?: string }; campaign?: CampaignRow }
        | null;
      if (!res.ok || !data) {
        flash("err", data?.error?.message ?? "Action failed.");
        return null;
      }
      if (data.campaign) {
        setRows((prev) => [data.campaign!, ...prev.filter((c) => c.id !== data.campaign!.id)]);
      }
      router.refresh();
      return data;
    } catch {
      flash("err", "Network error — please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="ws-toolbar" style={{ marginBottom: "1rem" }}>
        {canManage ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
            + New campaign
          </button>
        ) : null}
        <span className="text-small text-muted">
          Campaigns become public once active — engagement (done/target) flows in from verified impact records.
        </span>
      </div>

      {rows.length === 0 ? <p className="ws-empty">No campaigns yet — create the first one.</p> : (
        <div className="ws-panel" style={{ padding: 0 }}>
          <table className="ws-table">
            <thead>
              <tr>
                <th>Code</th><th>Title</th><th>Area</th><th>State</th><th>Window</th>
                <th>Progress</th><th>Status</th>{canManage ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><code>{c.code}</code></td>
                  <td>
                    {c.status === "active" || c.status === "completed" ? (
                      <a className="text-link" href={`/campaigns/${c.slug}`}>{c.title}</a>
                    ) : c.title}
                  </td>
                  <td>{c.missionArea === "climate" ? "Climate" : "Child rights"}</td>
                  <td>{c.stateName}</td>
                  <td>{c.startsOn}{c.endsOn ? ` → ${c.endsOn}` : ""}</td>
                  <td>{c.done}/{c.target} {c.unit}</td>
                  <td><span className={`status-chip ${CHIP[c.status] ?? "status-neutral"}`}>{c.status}</span></td>
                  {canManage ? (
                    <td>
                      <div className="ws-toolbar">
                        {(TRANSITIONS[c.status] ?? []).map((to) => {
                          if (to === "active" && !canPublish) return null;
                          return (
                            <button
                              key={to} type="button" disabled={busy}
                              className="btn btn-secondary btn-sm"
                              onClick={() => call(`/api/v1/campaigns/${c.id}`, "POST", { to })}
                            >
                              → {to}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNew ? (
        <div className="ws-dialog" role="dialog" aria-modal="true" aria-label="New campaign">
          <form
            className="ws-dialog-card"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const payload = {
                title: String(fd.get("title") ?? ""),
                missionArea: String(fd.get("missionArea") ?? "climate"),
                stateName: String(fd.get("stateName") ?? ""),
                summary: String(fd.get("summary") ?? ""),
                startsOn: String(fd.get("startsOn") ?? ""),
                endsOn: String(fd.get("endsOn") ?? ""),
                target: Number(fd.get("target") ?? 0),
                unit: String(fd.get("unit") ?? ""),
              };
              const data = await call("/api/v1/campaigns", "POST", payload);
              if (data) setShowNew(false);
            }}
          >
            <h2>New campaign</h2>
            <div className="field">
              <label htmlFor="cm-title">Title</label>
              <input id="cm-title" name="title" required minLength={2} />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="cm-area">Mission area</label>
                <select id="cm-area" name="missionArea" defaultValue="climate">
                  <option value="climate">Climate action</option>
                  <option value="child_rights">Child rights</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="cm-state">State</label>
                <input id="cm-state" name="stateName" required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="cm-summary">Summary</label>
              <textarea id="cm-summary" name="summary" required minLength={10} rows={3} />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="cm-start">Starts on</label>
                <input id="cm-start" name="startsOn" type="date" required />
              </div>
              <div className="field">
                <label htmlFor="cm-end">Ends on (optional)</label>
                <input id="cm-end" name="endsOn" type="date" />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="cm-target">Target</label>
                <input id="cm-target" name="target" type="number" min={1} required defaultValue={100} />
              </div>
              <div className="field">
                <label htmlFor="cm-unit">Unit</label>
                <input id="cm-unit" name="unit" required placeholder="trees · kits · sessions" defaultValue="trees" />
              </div>
            </div>
            <div className="ws-toolbar" style={{ marginTop: "0.9rem" }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Create campaign"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowNew(false)}>Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      {toast ? (
        <div className="ws-toast" role="status" style={{ background: toast.kind === "err" ? "var(--color-status-danger)" : "var(--color-ink)" }}>
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
