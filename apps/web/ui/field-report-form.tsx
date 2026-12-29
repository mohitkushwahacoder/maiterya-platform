"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { browserStore, enqueueOutbox } from "@ui/outbox";

/* ── Field data capture form (docs/06 §6.1) — the submitter-side surface
   that pairs with the admin review queue. Works OFFLINE (R5 PWA
   evaluation, docs/17): with no network the submission is queued in the
   localStorage outbox and flushed automatically on reconnect; while
   online a create POSTs immediately and an edit autosaves via PATCH. ── */

export const ACTIVITY_TYPES: { value: string; label: string }[] = [
  { value: "education_session", label: "Education session" },
  { value: "plantation", label: "Plantation" },
  { value: "cleanup", label: "Clean-up" },
  { value: "survey", label: "Survey" },
  { value: "community_meeting", label: "Community meeting" },
  { value: "other", label: "Other" },
];

export interface FormProject {
  id: string;
  title: string;
}
export interface FormGeo {
  id: string;
  name: string;
}
export interface FormDistrict extends FormGeo {
  stateId: string;
}

const DRAFT_KEY = "maiterya.fieldreport.draft";

export interface FieldReportFormValue {
  projectId: string;
  activityType: string;
  stateId: string;
  districtId: string;
  activityDate: string;
  attendanceAdults: string;
  attendanceChildren: string;
  volunteerHours: string;
  narrative: string;
}

const emptyValue = (today: string): FieldReportFormValue => ({
  projectId: "",
  activityType: "education_session",
  stateId: "",
  districtId: "",
  activityDate: today,
  attendanceAdults: "0",
  attendanceChildren: "0",
  volunteerHours: "",
  narrative: "",
});

type Banner = { kind: "info" | "error" | "ok"; text: string } | null;

export function FieldReportForm({
  projects,
  allowedStates,
  allowedDistricts,
  mode,
  reportId,
  initial,
}: {
  projects: FormProject[];
  allowedStates: FormGeo[];
  allowedDistricts: FormDistrict[];
  mode: "create" | "edit";
  reportId?: string;
  initial?: Partial<FieldReportFormValue>;
}) {
  const router = useRouter();
  const store = useMemo(() => browserStore(), []);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [value, setValue] = useState<FieldReportFormValue>(() => {
    const base = emptyValue(today);
    if (initial) return { ...base, ...initial };
    if (mode === "create") {
      // draft continuity: unfinished local draft survives reloads/offline
      try {
        const saved = window.localStorage.getItem(DRAFT_KEY);
        if (saved) return { ...base, ...(JSON.parse(saved) as FieldReportFormValue) };
      } catch {
        /* corrupt draft — start clean */
      }
    }
    return base;
  });
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);
  const [autosaveNote, setAutosaveNote] = useState<string | null>(null);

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

  // persist the in-progress draft locally (create mode)
  useEffect(() => {
    if (mode !== "create") return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(value));
    } catch {
      /* storage full/blocked — the form still works in memory */
    }
  }, [value, mode]);

  const districtsForState = (stateId: string) =>
    allowedDistricts.filter((d) => d.stateId === stateId);

  function set<K extends keyof FieldReportFormValue>(key: K, v: FieldReportFormValue[K]) {
    setValue((prev) => {
      const next = { ...prev, [key]: v };
      if (key === "stateId") next.districtId = ""; // geography cascade reset
      return next;
    });
  }

  function validate(): string | null {
    if (!value.projectId) return "Choose the project this activity belongs to.";
    if (!allowedStates.some((s) => s.id === value.stateId)) return "Choose a state.";
    if (!districtsForState(value.stateId).some((d) => d.id === value.districtId)) {
      return "Choose a district.";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.activityDate)) return "The activity date is required.";
    for (const [label, raw] of [
      ["Adults present", value.attendanceAdults],
      ["Children present", value.attendanceChildren],
    ] as const) {
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0 || n > 100000) {
        return `${label} must be a whole number between 0 and 100000.`;
      }
    }
    if (value.volunteerHours !== "") {
      const h = Number(value.volunteerHours);
      if (!(h >= 0 && h <= 10000)) return "Volunteer hours must be between 0 and 10000.";
    }
    const narrative = value.narrative.trim();
    if (narrative.length < 20) return "The narrative needs at least 20 characters — what happened, where, who took part.";
    if (narrative.length > 5000) return "The narrative allows up to 5000 characters.";
    return null;
  }

  function payload() {
    return {
      projectId: value.projectId,
      activityType: value.activityType,
      stateId: value.stateId,
      districtId: value.districtId,
      activityDate: value.activityDate,
      attendanceAdults: Number(value.attendanceAdults),
      attendanceChildren: Number(value.attendanceChildren),
      ...(value.volunteerHours !== "" ? { volunteerHours: Number(value.volunteerHours) } : {}),
      narrative: value.narrative.trim(),
    };
  }

  /* ── create ── */
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setBanner({ kind: "error", text: problem });
      return;
    }
    if (!navigator.onLine) {
      queueOffline();
      return;
    }
    setPending(true);
    setBanner(null);
    try {
      const res = await fetch("/api/v1/field-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload()),
      });
      const body = (await res.json().catch(() => null)) as
        | { report?: { id: string }; error?: { message?: string } }
        | null;
      if (res.ok && body?.report) {
        try {
          window.localStorage.removeItem(DRAFT_KEY);
        } catch {
          /* best effort */
        }
        router.push(`/app/field-reports/${body.report.id}`);
      } else {
        setBanner({ kind: "error", text: body?.error?.message ?? "The report could not be created." });
      }
    } catch {
      queueOffline();
    } finally {
      setPending(false);
    }
  }

  function queueOffline() {
    const clientRef =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `ref-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    enqueueOutbox(store, clientRef, payload());
    // tell mounted outbox indicators (OutboxStatus) the queue changed — the
    // status bar is the SINGLE flush coordinator (it auto-flushes on the
    // `online` event). The form deliberately registers no flush listener of
    // its own: two coordinators double-submit even with the in-flight guard
    // when the bundler loads this module in more than one chunk instance.
    window.dispatchEvent(new CustomEvent("maiterya:outbox"));
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* best effort */
    }
    setValue(emptyValue(today));
    setBanner({
      kind: "ok",
      text: "You are offline — the report is saved on this device and will submit automatically when the connection returns.",
    });
  }

  /* ── edit (autosave, docs/06 §6.1 draft workflow) ── */
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(value);
  latest.current = value;

  const autosave = useCallback(async () => {
    if (mode !== "edit" || !reportId) return;
    const v = latest.current;
    const partial: Record<string, unknown> = {
      projectId: v.projectId,
      activityType: v.activityType,
      stateId: v.stateId,
      districtId: v.districtId,
      activityDate: v.activityDate,
      attendanceAdults: Number(v.attendanceAdults),
      attendanceChildren: Number(v.attendanceChildren),
      narrative: v.narrative.trim(),
    };
    if (v.volunteerHours !== "") partial.volunteerHours = Number(v.volunteerHours);
    try {
      const res = await fetch(`/api/v1/field-reports?id=${encodeURIComponent(reportId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(partial),
      });
      setAutosaveNote(
        res.ok
          ? `Autosaved ${new Date().toLocaleTimeString("en-IN")}`
          : "Autosave failed — check the connection and keep editing.",
      );
    } catch {
      setAutosaveNote("Offline — changes will be lost unless you stay on this page. Reconnect and edit again before leaving.");
    }
  }, [mode, reportId]);

  useEffect(() => {
    if (mode !== "edit") return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      void autosave();
    }, 1200);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const districtOptions = districtsForState(value.stateId);

  return (
    <form onSubmit={submit} noValidate>
      {banner ? (
        <p
          className={banner.kind === "error" ? "form-error" : "text-small"}
          role={banner.kind === "error" ? "alert" : "status"}
          style={
            banner.kind === "error"
              ? undefined
              : { border: "1px solid var(--color-line)", borderRadius: "0.5rem", padding: "0.5rem 0.75rem" }
          }
        >
          {online ? "" : "Offline — "}
          {banner.text}
        </p>
      ) : null}
      {!online && banner?.kind !== "ok" ? (
        <p className="text-small" role="status" style={{ border: "1px solid var(--color-line)", borderRadius: "0.5rem", padding: "0.5rem 0.75rem" }}>
          Offline — you can still fill this form; submitting queues it on this device.
        </p>
      ) : null}
      {mode === "edit" && autosaveNote ? (
        <p className="text-small text-muted" role="status">{autosaveNote}</p>
      ) : null}

      <div className="field">
        <label htmlFor="frf-project">Project</label>
        <select
          id="frf-project"
          value={value.projectId}
          onChange={(e) => set("projectId", e.target.value)}
          required
        >
          <option value="">Choose the project…</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="frf-type">Activity type</label>
        <select
          id="frf-type"
          value={value.activityType}
          onChange={(e) => set("activityType", e.target.value)}
        >
          {ACTIVITY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="frf-state">State {allowedStates.length === 1 ? "(your scope)" : ""}</label>
          <select
            id="frf-state"
            value={value.stateId}
            onChange={(e) => set("stateId", e.target.value)}
            required
          >
            <option value="">Choose a state…</option>
            {allowedStates.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="frf-district">District</label>
          <select
            id="frf-district"
            value={value.districtId}
            onChange={(e) => set("districtId", e.target.value)}
            required
            disabled={value.stateId === ""}
          >
            <option value="">Choose a district…</option>
            {districtOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="frf-date">Activity date</label>
          <input
            id="frf-date"
            type="date"
            value={value.activityDate}
            onChange={(e) => set("activityDate", e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="frf-hours">Volunteer hours</label>
          <input
            id="frf-hours"
            type="number"
            min={0}
            max={10000}
            step={0.5}
            value={value.volunteerHours}
            onChange={(e) => set("volunteerHours", e.target.value)}
            placeholder="0"
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="frf-adults">Adults present</label>
          <input
            id="frf-adults"
            type="number"
            min={0}
            max={100000}
            step={1}
            value={value.attendanceAdults}
            onChange={(e) => set("attendanceAdults", e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="frf-children">Children present</label>
          <input
            id="frf-children"
            type="number"
            min={0}
            max={100000}
            step={1}
            value={value.attendanceChildren}
            onChange={(e) => set("attendanceChildren", e.target.value)}
            required
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="frf-narrative">Narrative</label>
        <textarea
          id="frf-narrative"
          rows={6}
          maxLength={5000}
          value={value.narrative}
          onChange={(e) => set("narrative", e.target.value)}
          placeholder="What happened, where, who took part, what was learned…"
          aria-describedby="frf-narrative-help"
        />
        <p className="help-text" id="frf-narrative-help">
          Aggregate counts only — no names or household identifiers (docs/06 §6.4). Minimum 20 characters.
        </p>
      </div>

      {mode === "create" ? (
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create draft report"}
        </button>
      ) : (
        <p className="text-small text-muted" style={{ marginTop: "0.5rem" }}>
          Every change autosaves as long as this report stays a draft. Submit it for review below.
        </p>
      )}
    </form>
  );
}
