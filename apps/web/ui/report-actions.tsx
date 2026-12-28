"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Field-report review actions (docs/06 §6.1 workflow): submit (own
   drafts/returns), approve / return / reject (approver class). Talks to the
   existing PUT /api/v1/field-reports?id=&action= transition endpoint and
   surfaces certificates issued on approval (R3 exit criterion). ── */

type ReportStatus = "draft" | "submitted" | "returned" | "approved" | "rejected";

interface CertIssued {
  id: string;
  certificateNo?: string;
}

export function ReportActions({
  id,
  status,
  canApprove,
  isOwnDraft,
}: {
  id: string;
  status: ReportStatus;
  canApprove: boolean;
  isOwnDraft: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function transition(action: "submit" | "approve" | "return" | "reject") {
    if (action !== "submit" && action !== "approve" && note.trim() === "") {
      setMsg({ ok: false, text: "A reviewer note is required to return or reject a report." });
      return;
    }
    setBusy(action);
    setMsg(null);
    const res = await fetch(
      `/api/v1/field-reports?id=${encodeURIComponent(id)}&action=${action}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: note.trim() }),
      },
    );
    const body = (await res.json().catch(() => null)) as
      | { report?: { status: string }; certificates?: CertIssued[]; error?: { message?: string } }
      | null;
    setBusy(null);
    if (!res.ok || !body?.report) {
      setMsg({ ok: false, text: body?.error?.message ?? "That transition was not allowed." });
      return;
    }
    if (action === "approve") {
      const certs = body.certificates ?? [];
      setMsg({
        ok: true,
        text: certs.length > 0
          ? `Approved. Certificates issued: ${certs.map((c) => c.id).join(", ")}.`
          : "Approved.",
      });
    } else {
      setMsg({ ok: true, text: action === "submit" ? "Submitted for review." : `Report ${action}ed.` });
    }
    setNote("");
    router.refresh();
  }

  const showSubmit = isOwnDraft && (status === "draft" || status === "returned");
  const showReview = canApprove && status === "submitted";

  if (!showSubmit && !showReview) {
    return (
      <p className="help-text" style={{ margin: 0 }}>
        {status === "approved" ? "Approved — locked; certificates issued automatically." :
         status === "rejected" ? "Rejected — closed." :
         status === "submitted" && !canApprove ? "Awaiting review by an approver." :
         "No actions available in this state for your roles."}
      </p>
    );
  }

  return (
    <div className="card" style={{ display: "grid", gap: "0.75rem" }}>
      {showReview ? (
        <>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor={`ra-${id}`}>Reviewer note (required for return / reject)</label>
            <textarea
              id={`ra-${id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="What is missing, or why this is approved…"
            />
          </div>
          <div role="group" aria-label="Review decision" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button className="btn btn-primary" disabled={busy !== null} onClick={() => transition("approve")}>
              {busy === "approve" ? "Approving…" : "Approve"}
            </button>
            <button className="btn btn-outline" disabled={busy !== null} onClick={() => transition("return")}>
              {busy === "return" ? "Returning…" : "Return for rework"}
            </button>
            <button className="btn btn-secondary" disabled={busy !== null} onClick={() => transition("reject")}>
              {busy === "reject" ? "Rejecting…" : "Reject"}
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button className="btn btn-primary" disabled={busy !== null} onClick={() => transition("submit")}>
            {busy === "submit" ? "Submitting…" : "Submit for review"}
          </button>
        </div>
      )}
      {msg ? (
        <span className={msg.ok ? "text-small" : "form-error"} role="status">{msg.text}</span>
      ) : null}
    </div>
  );
}
