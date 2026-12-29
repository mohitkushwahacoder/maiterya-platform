"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Programs & projects manager: real CRUD + lifecycle transitions through
   the state machine (draft → … → archived) with server-side permission
   checks and audit logging. No decorative buttons — every action hits the API. ── */

export interface ProgramRow {
  id: string;
  code: string;
  slug: string;
  title: string;
  missionArea: "climate" | "child_rights";
  stateName: string;
  districtName: string | null;
  status: string;
  summary: string;
  startedOn: string;
}

const TRANSITIONS: Record<string, string[]> = {
  draft: ["in_review"],
  in_review: ["approved", "draft"],
  approved: ["published", "draft"],
  published: ["active", "archived"],
  active: ["paused", "completed", "archived"],
  paused: ["active", "archived"],
  completed: ["archived"],
  archived: [],
};

const CHIP: Record<string, string> = {
  draft: "status-neutral", in_review: "status-warn", approved: "status-warn",
  published: "status-published", active: "status-published",
  paused: "status-warn", completed: "status-published", archived: "status-archived",
};

type Toast = { kind: "ok" | "err"; text: string } | null;

export function ProgramManager({
  initial,
  canManage,
  canPublish,
}: {
  initial: ProgramRow[];
  canManage: boolean;
  canPublish: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [toast, setToast] = useState<Toast>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<ProgramRow | null>(null);
  const [busy, setBusy] = useState(false);

  function flash(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4200);
  }

  async function call(url: string, method: string, body: unknown): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: { message?: string }; program?: ProgramRow }
        | null;
      if (!res.ok || !data?.program) {
        flash("err", data?.error?.message ?? "Action failed.");
        return false;
      }
      setRows((prev) => {
        const next = prev.filter((p) => p.id !== data.program!.id);
        return [data.program!, ...next];
      });
      flash("ok", "Saved.");
      router.refresh();
      return true;
    } catch {
      flash("err", "Network error — please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const form = (p: ProgramRow | null, close: () => void) => (
    <form
      className="ws-dialog-card"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const payload = {
          title: String(fd.get("title") ?? ""),
          titleHi: String(fd.get("titleHi") ?? ""),
          missionArea: String(fd.get("missionArea") ?? "climate"),
          stateName: String(fd.get("stateName") ?? ""),
          districtName: String(fd.get("districtName") ?? ""),
          summary: String(fd.get("summary") ?? ""),
          startedOn: String(fd.get("startedOn") ?? ""),
        };
        const okCall = p
          ? await call(`/api/v1/programs/${p.id}`, "PATCH", payload)
          : await call("/api/v1/programs", "POST", payload);
        if (okCall) close();
      }}
    >
      <h2>{p ? `Edit ${p.title}` : "New program"}</h2>
      <div className="field">
        <label htmlFor="pm-title">Title</label>
        <input id="pm-title" name="title" required minLength={2} defaultValue={p?.title ?? ""} />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="pm-area">Mission area</label>
          <select id="pm-area" name="missionArea" defaultValue={p?.missionArea ?? "climate"}>
            <option value="climate">Climate action</option>
            <option value="child_rights">Child rights</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="pm-state">State</label>
          <input id="pm-state" name="stateName" required defaultValue={p?.stateName ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="pm-district">District (optional)</label>
          <input id="pm-district" name="districtName" defaultValue={p?.districtName ?? ""} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="pm-summary">Summary</label>
        <textarea id="pm-summary" name="summary" required minLength={10} rows={3} defaultValue={p?.summary ?? ""} />
      </div>
      <div className="field">
        <label htmlFor="pm-start">Start date</label>
        <input id="pm-start" name="startedOn" type="date" required defaultValue={p?.startedOn ?? ""} />
      </div>
      <div className="ws-toolbar" style={{ marginTop: "0.9rem" }}>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : p ? "Save changes" : "Create program"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={close}>Cancel</button>
      </div>
    </form>
  );

  return (
    <div>
      <div className="ws-toolbar" style={{ marginBottom: "1rem" }}>
        {canManage ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
            + New program
          </button>
        ) : null}
        <span className="text-small text-muted">
          Lifecycle: draft → review → approved → published → active → completed. Publishing requires the publish permission.
        </span>
      </div>

      {rows.length === 0 ? <p className="ws-empty">No programs yet — create the first one.</p> : (
        <div className="ws-panel" style={{ padding: 0 }}>
          <table className="ws-table">
            <thead>
              <tr><th>Code</th><th>Title</th><th>Area</th><th>State</th><th>Started</th><th>Status</th>{canManage ? <th>Actions</th> : null}</tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><code>{p.code}</code></td>
                  <td>
                    {p.status === "published" || p.status === "active" || p.status === "completed" ? (
                      <a className="text-link" href={`/projects/${p.slug}`}>{p.title}</a>
                    ) : p.title}
                  </td>
                  <td>{p.missionArea === "climate" ? "Climate" : "Child rights"}</td>
                  <td>{p.stateName}{p.districtName ? ` · ${p.districtName}` : ""}</td>
                  <td>{p.startedOn}</td>
                  <td><span className={`status-chip ${CHIP[p.status] ?? "status-neutral"}`}>{p.status}</span></td>
                  {canManage ? (
                    <td>
                      <div className="ws-toolbar">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(p)}>Edit</button>
                        {(TRANSITIONS[p.status] ?? []).map((to) => {
                          if ((to === "published" || to === "active") && !canPublish) return null;
                          return (
                            <button
                              key={to} type="button" disabled={busy}
                              className="btn btn-secondary btn-sm"
                              onClick={() => call(`/api/v1/programs/${p.id}`, "POST", { to })}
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
        <div className="ws-dialog" role="dialog" aria-modal="true" aria-label="New program">
          {form(null, () => setShowNew(false))}
        </div>
      ) : null}
      {editing ? (
        <div className="ws-dialog" role="dialog" aria-modal="true" aria-label="Edit program">
          {form(editing, () => setEditing(null))}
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
