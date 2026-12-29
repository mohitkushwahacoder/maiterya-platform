"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Beneficiary registry: minimal PII (name + age band, no birthdate, no
   guardian contacts in this table), restricted access, scope-enforced,
   every read row and write audit-logged server-side. ── */

export interface BeneficiaryRow {
  id: string;
  code: string;
  name: string;
  gender: string;
  ageBand: string;
  stateId: string;
  districtId: string | null;
  locality: string | null;
  programId: string | null;
  status: string;
  supportNote: string | null;
  consentOnFile: boolean;
  enrolledOn: string;
  createdByName: string;
}

type Toast = { kind: "ok" | "err"; text: string } | null;

export function BeneficiaryManager({
  initial,
  canRegister,
  programs,
}: {
  initial: BeneficiaryRow[];
  canRegister: boolean;
  programs: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [toast, setToast] = useState<Toast>(null);
  const [showNew, setShowNew] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  function flash(kind: "ok" | "err", text: string) {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4200);
  }

  const visible = rows.filter((b) => {
    if (statusFilter !== "all" && b.status !== statusFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q);
  });

  async function create(payload: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/beneficiaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: { message?: string }; beneficiary?: BeneficiaryRow }
        | null;
      if (!res.ok || !data?.beneficiary) {
        flash("err", data?.error?.message ?? "Registration failed.");
        return false;
      }
      setRows((prev) => [data.beneficiary!, ...prev]);
      flash("ok", `Beneficiary ${data.beneficiary.code} registered.`);
      router.refresh();
      return true;
    } catch {
      flash("err", "Network error — please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/beneficiaries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: { message?: string }; beneficiary?: BeneficiaryRow }
        | null;
      if (!res.ok || !data?.beneficiary) {
        flash("err", data?.error?.message ?? "Update failed.");
        return;
      }
      setRows((prev) => prev.map((b) => (b.id === id ? data.beneficiary! : b)));
      flash("ok", "Status updated.");
      router.refresh();
    } catch {
      flash("err", "Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="ws-toolbar" style={{ marginBottom: "1rem" }}>
        {canRegister ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
            + Register beneficiary
          </button>
        ) : null}
        <div className="ws-filter" style={{ margin: 0 }}>
          <div className="field">
            <label htmlFor="bf-q" className="visually-hidden">Search</label>
            <input
              id="bf-q" placeholder="Search name or code" value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="bf-status" className="visually-hidden">Status</label>
            <select id="bf-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="enrolled">Enrolled</option>
              <option value="active">Active</option>
              <option value="alumni">Alumni</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
        <span className="text-small text-muted">
          Restricted data: access is role- and geography-scoped; every action is audit-logged.
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="ws-empty">No beneficiaries match — {rows.length} record(s) in your scope.</p>
      ) : (
        <div className="ws-panel" style={{ padding: 0 }}>
          <table className="ws-table">
            <thead>
              <tr>
                <th>Code</th><th>Name</th><th>Age band</th><th>Geography</th>
                <th>Program</th><th>Enrolled</th><th>Consent</th><th>Status</th>{canRegister ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((b) => (
                <tr key={b.id}>
                  <td><code>{b.code}</code></td>
                  <td>{b.name}</td>
                  <td>{b.ageBand} · {b.gender}</td>
                  <td>{b.stateId}{b.districtId ? ` · ${b.districtId}` : ""}</td>
                  <td>{b.programId ?? "—"}</td>
                  <td>{b.enrolledOn}</td>
                  <td>{b.consentOnFile ? "on file" : <span className="status-chip status-warn">missing</span>}</td>
                  <td><span className="status-chip status-neutral">{b.status}</span></td>
                  {canRegister ? (
                    <td>
                      <div className="ws-toolbar">
                        {b.status === "enrolled" ? (
                          <button type="button" className="btn btn-secondary btn-sm" disabled={busy}
                            onClick={() => updateStatus(b.id, "active")}>→ active</button>
                        ) : null}
                        {b.status === "active" ? (
                          <button type="button" className="btn btn-secondary btn-sm" disabled={busy}
                            onClick={() => updateStatus(b.id, "alumni")}>→ alumni</button>
                        ) : null}
                        {b.status !== "closed" ? (
                          <button type="button" className="btn btn-secondary btn-sm" disabled={busy}
                            onClick={() => updateStatus(b.id, "closed")}>→ close</button>
                        ) : null}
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
        <div className="ws-dialog" role="dialog" aria-modal="true" aria-label="Register beneficiary">
          <form
            className="ws-dialog-card"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const payload = {
                name: String(fd.get("name") ?? ""),
                gender: String(fd.get("gender") ?? "undisclosed"),
                ageBand: String(fd.get("ageBand") ?? "6-11"),
                stateId: String(fd.get("stateId") ?? ""),
                districtId: String(fd.get("districtId") ?? ""),
                locality: String(fd.get("locality") ?? ""),
                programId: String(fd.get("programId") ?? ""),
                supportNote: String(fd.get("supportNote") ?? ""),
                consentOnFile: fd.get("consentOnFile") === "on",
              };
              if (await create(payload)) setShowNew(false);
            }}
          >
            <h2>Register beneficiary</h2>
            <p className="text-small text-muted">
              Record only what the program needs: age band, not birthdate; no guardian contact in this table.
            </p>
            <div className="field-row">
              <div className="field">
                <label htmlFor="bn-name">Name</label>
                <input id="bn-name" name="name" required minLength={2} />
              </div>
              <div className="field">
                <label htmlFor="bn-gender">Gender</label>
                <select id="bn-gender" name="gender" defaultValue="undisclosed">
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                  <option value="undisclosed">Undisclosed</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="bn-age">Age band</label>
                <select id="bn-age" name="ageBand" defaultValue="6-11">
                  <option value="0-5">0–5</option>
                  <option value="6-11">6–11</option>
                  <option value="12-17">12–17</option>
                  <option value="18-59">18–59</option>
                  <option value="60+">60+</option>
                </select>
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="bn-state">State code</label>
                <input id="bn-state" name="stateId" required placeholder="raj" />
              </div>
              <div className="field">
                <label htmlFor="bn-district">District (optional)</label>
                <input id="bn-district" name="districtId" placeholder="raj-jaipur" />
              </div>
              <div className="field">
                <label htmlFor="bn-locality">Locality (optional)</label>
                <input id="bn-locality" name="locality" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="bn-program">Program</label>
              <select id="bn-program" name="programId" defaultValue="">
                <option value="">— none yet —</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="bn-note">Support note (optional)</label>
              <textarea id="bn-note" name="supportNote" rows={2} />
            </div>
            <div className="field">
              <label htmlFor="bn-consent">
                <input id="bn-consent" name="consentOnFile" type="checkbox" style={{ width: "auto", marginRight: "0.5rem" }} />
                Consent form is on file
              </label>
            </div>
            <div className="ws-toolbar" style={{ marginTop: "0.9rem" }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Saving…" : "Register"}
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
