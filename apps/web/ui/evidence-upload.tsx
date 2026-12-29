"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/* ── Evidence attach for own drafts (docs/06 §6.2): images/PDF, EXIF-stripped
   and malware-scanned at ingest by the existing endpoint. Depicts-children
   files require an explicit media-consent confirmation. Requires a network
   connection — file uploads stay online-only in this R5 evaluation (docs/17
   status note); report text itself queues offline. ── */

const kb = (n: number) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);

export function EvidenceUpload({ reportId, attached }: { reportId: string; attached: number }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [depicts, setDepicts] = useState(false);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setMsg({ ok: false, text: "Choose a file first (photo or PDF up to 8/10 MB)." });
      return;
    }
    if (!navigator.onLine) {
      setMsg({
        ok: false,
        text: "You are offline — evidence uploads need a connection. The report text queues offline; attach files once you are back online.",
      });
      return;
    }
    if (depicts && !consent) {
      setMsg({
        ok: false,
        text: "This file is tagged as depicting identifiable children — confirm that a media-consent record exists before uploading.",
      });
      return;
    }
    setPending(true);
    setMsg(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("depictsChildren", String(depicts));
      body.set("consentRecorded", String(consent));
      const res = await fetch(`/api/v1/field-reports/evidence?id=${encodeURIComponent(reportId)}`, {
        method: "POST",
        body,
      });
      const parsed = (await res.json().catch(() => null)) as
        | { evidence?: { filename: string }; error?: { message?: string } }
        | null;
      if (res.ok && parsed?.evidence) {
        setMsg({ ok: true, text: `${parsed.evidence.filename} attached and scanned clean.` });
        if (fileRef.current) fileRef.current.value = "";
        setDepicts(false);
        setConsent(false);
        router.refresh();
      } else {
        setMsg({ ok: false, text: parsed?.error?.message ?? "The upload was rejected." });
      }
    } catch {
      setMsg({ ok: false, text: "Network error — try again when connected." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "0.75rem" }}>
      <p className="text-small" style={{ margin: 0 }}>
        {attached} file{attached === 1 ? "" : "s"} on record · images and PDF only ·
        private to the review workflow, never public.
      </p>
      <div className="field">
        <label htmlFor={`ev-${reportId}`}>Attach evidence (photo or PDF)</label>
        <input
          id={`ev-${reportId}`}
          type="file"
          ref={fileRef}
          accept="image/jpeg,image/png,image/webp,image/avif,application/pdf"
        />
      </div>
      <label className="text-small" style={{ display: "flex", gap: "0.5rem", alignItems: "baseline" }}>
        <input
          type="checkbox"
          checked={depicts}
          onChange={(e) => {
            setDepicts(e.target.checked);
            if (!e.target.checked) setConsent(false);
          }}
        />
        This file depicts identifiable children
      </label>
      {depicts ? (
        <label className="text-small" style={{ display: "flex", gap: "0.5rem", alignItems: "baseline" }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          A media-consent record for these children exists (required to upload)
        </label>
      ) : null}
      <div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={upload} disabled={pending || !online}>
          {pending ? "Scanning & attaching…" : "Attach to this report"}
        </button>
      </div>
      {msg ? (
        <span className={msg.ok ? "text-small" : "form-error"} role={msg.ok ? "status" : "alert"}>
          {msg.text}
        </span>
      ) : null}
      {!online ? <p className="help-text">Uploads are online-only; the report itself works offline.</p> : null}
    </div>
  );
}
