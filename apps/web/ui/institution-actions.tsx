"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GEO_STATES, GEO_DISTRICTS, getState } from "@core/domain/geo";

/* ── Institution console actions (docs/16 §3.7): create form + per-record
   status transitions with reason, engagement notes, programme links and the
   CSR utilisation report download. Every mutation is audit-logged
   server-side; reasons are required on status/unlink (docs/16 §4 rule 2). ── */

const TYPES = ["school", "college", "ngo", "corporate", "government"] as const;

export function InstitutionCreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]>("school");
  const [stateId, setStateId] = useState("raj");
  const [districtId, setDistrictId] = useState("raj-jaipur");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const districts = GEO_DISTRICTS.filter((d) => d.stateId === stateId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/v1/admin/institutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        institutionType: type,
        stateId,
        districtId,
        contactName,
        contactEmail,
        contactPhone: contactPhone || undefined,
        note: note || undefined,
      }),
    });
    const body = (await res.json().catch(() => null)) as
      | { institution?: { id: string; name: string }; error?: { message?: string } }
      | null;
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: body?.error?.message ?? "The record was not created." });
      return;
    }
    setMsg({ ok: true, text: `${body?.institution?.name ?? "Institution"} recorded — the detail view below now shows it.` });
    setName(""); setContactName(""); setContactEmail(""); setContactPhone(""); setNote("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate={false} aria-label="Add an institution record">
      <h3 style={{ marginBottom: 0 }}>Add an institution</h3>
      <p className="text-small text-muted" style={{ marginTop: "0.25rem" }}>
        Convert a qualified enquiry into a partner record (J11) — type, geography and contact person.
      </p>
      <div className="field-row">
        <div className="field">
          <label htmlFor="inst-name">Institution name</label>
          <input id="inst-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        </div>
        <div className="field">
          <label htmlFor="inst-type">Type</label>
          <select id="inst-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="inst-state">State</label>
          <select id="inst-state" value={stateId} onChange={(e) => {
            setStateId(e.target.value);
            const first = GEO_DISTRICTS.find((d) => d.stateId === e.target.value);
            setDistrictId(first?.id ?? "");
          }}>
            {GEO_STATES.map((s) => <option key={s.id} value={s.id}>{s.nameEn}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="inst-district">District</label>
          <select id="inst-district" value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
            {districts.length > 0 ? districts.map((d) => (
              <option key={d.id} value={d.id}>{d.nameEn}</option>
            )) : <option value="">—</option>}
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="inst-cname">Contact person</label>
          <input id="inst-cname" value={contactName} onChange={(e) => setContactName(e.target.value)} required maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="inst-cemail">Contact email</label>
          <input id="inst-cemail" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} required maxLength={254} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="inst-cphone">Contact phone (optional)</label>
        <input id="inst-cphone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} maxLength={20} />
      </div>
      <div className="field">
        <label htmlFor="inst-note">First engagement note (optional)</label>
        <textarea id="inst-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000}
          placeholder="How the partnership started — visible in the engagement history." />
      </div>
      <button className="btn btn-primary" type="submit" disabled={busy || name.trim().length < 2 || contactName.trim().length < 2 || !contactEmail}>
        {busy ? "Saving…" : "Create record"}
      </button>
      {msg ? <p className={msg.ok ? "text-small" : "form-error"} role="status" style={{ marginTop: "0.75rem" }}>{msg.text}</p> : null}
    </form>
  );
}

export function InstitutionActions({
  institutionId,
  status,
  linkedProjectIds,
  projects,
}: {
  institutionId: string;
  status: string;
  linkedProjectIds: string[];
  projects: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [note, setNote] = useState("");
  const [projectId, setProjectId] = useState(projects.find((p) => !linkedProjectIds.includes(p.id))?.id ?? "");
  const [linkageNote, setLinkageNote] = useState("");
  const [unlinkProject, setUnlinkProject] = useState(linkedProjectIds[0] ?? "");

  const nextStatuses: { to: string; label: string }[] =
    status === "active" ? [{ to: "inactive", label: "Mark inactive" }, { to: "archived", label: "Archive" }] :
    status === "inactive" ? [{ to: "active", label: "Reactivate" }, { to: "archived", label: "Archive" }] : [];

  async function call(method: "PATCH" | "POST" | "DELETE", path: string, payload: unknown, okText: string) {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/v1/admin/institutions/${institutionId}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: body?.error?.message ?? "That action was not allowed." });
      return false;
    }
    setMsg({ ok: true, text: okText });
    router.refresh();
    return true;
  }

  return (
    <div className="institution-actions">
      <h4 style={{ margin: "0 0 0.5rem" }}>Manage record</h4>

      {nextStatuses.length > 0 ? (
        <form className="queue-actions" style={{ marginBottom: "0.75rem" }} onSubmit={async (e) => {
          e.preventDefault();
          const target = nextStatuses.find((s) => s.to === (e.submitter as HTMLButtonElement | null)?.dataset.to);
          if (!target) return;
          await call("PATCH", "", { status: target.to, reason }, `Status moved to ${target.to}.`);
          setReason("");
        }}>
          <input type="text" value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (required, audit-logged)" maxLength={500} required aria-label="Reason for status change" />
          {nextStatuses.map((s) => (
            <button key={s.to} type="submit" className="btn btn-outline btn-sm" data-to={s.to} disabled={busy || reason.trim().length < 3}>
              {s.label}
            </button>
          ))}
        </form>
      ) : null}

      <form className="queue-actions" style={{ marginBottom: "0.75rem" }} onSubmit={async (e) => {
        e.preventDefault();
        if (note.trim().length < 4) return;
        const done = await call("POST", "/notes", { note }, "Engagement note logged.");
        if (done) setNote("");
      }}>
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="Engagement note / follow-up (≥4 chars)" maxLength={2000} aria-label="Engagement note" />
        <button type="submit" className="btn btn-outline btn-sm" disabled={busy || note.trim().length < 4}>Log note</button>
      </form>

      {projects.length > 0 ? (
        <form className="queue-actions" style={{ marginBottom: "0.75rem" }} onSubmit={async (e) => {
          e.preventDefault();
          if (!projectId) return;
          const done = await call("POST", "/links", { projectId, linkageNote: linkageNote || undefined }, "Project linked.");
          if (done) setLinkageNote("");
        }}>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Link a project">
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}{linkedProjectIds.includes(p.id) ? " (linked)" : ""}</option>
            ))}
          </select>
          <input type="text" value={linkageNote} onChange={(e) => setLinkageNote(e.target.value)}
            placeholder="Linkage note (optional)" maxLength={500} aria-label="Linkage note" />
          <button type="submit" className="btn btn-outline btn-sm" disabled={busy || !projectId || linkedProjectIds.includes(projectId)}>Link project</button>
        </form>
      ) : null}

      {linkedProjectIds.length > 0 ? (
        <form className="queue-actions" style={{ marginBottom: "0.75rem" }} onSubmit={async (e) => {
          e.preventDefault();
          if (!unlinkProject || reason.trim().length < 3) return;
          const done = await call("DELETE", "/links", { projectId: unlinkProject, reason }, "Project unlinked.");
          if (done) setReason("");
        }}>
          <select value={unlinkProject} onChange={(e) => setUnlinkProject(e.target.value)} aria-label="Unlink a project">
            {linkedProjectIds.map((id) => {
              const p = projects.find((pr) => pr.id === id);
              return <option key={id} value={id}>{p?.title ?? id}</option>;
            })}
          </select>
          <input type="text" value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (required)" maxLength={500} aria-label="Reason for unlinking" />
          <button type="submit" className="btn btn-outline btn-sm" disabled={busy || !unlinkProject || reason.trim().length < 3}>Unlink</button>
        </form>
      ) : null}

      <p style={{ margin: "0.5rem 0" }}>
        <a className="btn btn-secondary btn-sm" href={`/api/v1/admin/institutions/${institutionId}/csr-report`} target="_blank" rel="noreferrer">
          Download CSR utilisation report (PDF)
        </a>
      </p>

      {msg ? <p className={msg.ok ? "text-small" : "form-error"} role="status" style={{ margin: "0.5rem 0 0" }}>{msg.text}</p> : null}
    </div>
  );
}

/** Geography label helper shared with the page. */
export function geoLabel(stateId: string, districtId: string | null): string {
  const s = getState(stateId)?.nameEn ?? stateId;
  const d = districtId ? GEO_DISTRICTS.find((x) => x.id === districtId)?.nameEn : null;
  return d ? `${s} · ${d}` : s;
}
