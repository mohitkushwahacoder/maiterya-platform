import { randomUUID } from "node:crypto";
import { st } from "@db/client";
import type { AuthUser } from "../auth/permissions";
import { actorLabel, audit } from "./platform";
import { stripImageMetadata } from "../media/sanitize";
import { saveMedia, readMediaBytes } from "../media/storage";

/* ── Evidence uploads (docs/06 §6.2) ──
   Private storage, reviewers only: files are attached to field reports and
   never served publicly. Images ≤ 8MB, documents ≤ 10MB (docs/06 §3.5 caps).
   Depicts-children flag enforces the consent-tag rule: child imagery needs
   a media-consent record before any reuse outside the review workflow.
   Metadata (EXIF/XMP/comments) is stripped at ingest (docs/06 §3.5); the
   malware-scan hook runs at the transport route before the repo is called. ── */

export interface EvidenceMeta {
  id: string;
  fieldReportId: string;
  filename: string;
  mime: string;
  size: number;
  depictsChildren: boolean;
  consentRecorded: boolean;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
}

interface EvidenceRow {
  id: string; fieldReportId: string; filename: string; mime: string; size: number;
  depictsChildren: number; consentRecorded: number; uploadedBy: string;
  uploadedByName: string; uploadedAt: string;
}

const META_COLS = `id, field_report_id AS fieldReportId, filename, mime, size,
  depicts_children AS depictsChildren, consent_recorded AS consentRecorded,
  uploaded_by AS uploadedBy, uploaded_by_name AS uploadedByName, uploaded_at AS uploadedAt`;

const rowToMeta = (r: EvidenceRow): EvidenceMeta => ({
  id: r.id, fieldReportId: r.fieldReportId, filename: r.filename, mime: r.mime,
  size: r.size, depictsChildren: r.depictsChildren === 1,
  consentRecorded: r.consentRecorded === 1, uploadedBy: r.uploadedBy,
  uploadedByName: r.uploadedByName, uploadedAt: r.uploadedAt,
});

const nowIso = () => new Date().toISOString();

const IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const DOC_MIME = new Set(["application/pdf"]);
const IMAGE_CAP = 8 * 1024 * 1024;  // 8MB (docs/06 §3.5)
const DOC_CAP = 10 * 1024 * 1024;  // 10MB

export function uploadValidation(mime: string, size: number): { ok: true } | { ok: false; reason: string } {
  if (IMAGE_MIME.has(mime) && size <= IMAGE_CAP) return { ok: true };
  if (DOC_MIME.has(mime) && size <= DOC_CAP) return { ok: true };
  if (IMAGE_MIME.has(mime) || DOC_MIME.has(mime)) return { ok: false, reason: `file exceeds its type limit (images ≤ 8MB, PDF ≤ 10MB)` };
  return { ok: false, reason: "only JPEG/PNG/WebP/AVIF images and PDF documents are accepted" };
}

export function attachEvidence(
  fieldReportId: string,
  file: { filename: string; mime: string; size: number; bytes: Buffer },
  flags: { depictsChildren: boolean; consentRecorded: boolean },
  actor: AuthUser,
): EvidenceMeta {
  const id = randomUUID();
  // strip EXIF/XMP/comments at ingest (docs/06 §3.5). Fail-safe: structural
  // parse failures keep the original bytes and are recorded in the audit.
  const sanitized = stripImageMetadata(file.mime, file.bytes);
  const bytes = sanitized.bytes;
  const size = bytes.length;
  // storage driver seam (R4): fs driver keeps bytes out of SQLite entirely;
  // sqlite driver writes them to the evidence_files.data column as before.
  const stored = saveMedia(id, bytes);
  st(
    `INSERT INTO evidence_files (id, field_report_id, filename, mime, size, depicts_children,
       consent_recorded, uploaded_by, uploaded_by_name, uploaded_at, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id, fieldReportId, file.filename.slice(0, 200), file.mime, size,
    flags.depictsChildren ? 1 : 0, flags.consentRecorded ? 1 : 0,
    actor.id, actorLabel(actor), nowIso(), stored.driver === "sqlite" ? bytes : null,
  );
  const row = st(`SELECT ${META_COLS} FROM evidence_files WHERE id = ?`).get(id) as EvidenceRow;
  audit(actor, "evidence.upload", "field_report", fieldReportId,
    `${actorLabel(actor)} attached evidence ${file.filename} (${size} bytes)`,
    { after: {
      evidenceId: id, mime: file.mime, depictsChildren: flags.depictsChildren,
      sanitized: { format: sanitized.format, stripped: sanitized.stripped, removed: sanitized.removed },
      storage: { driver: stored.driver, key: stored.key },
    } });
  return rowToMeta(row);
}

export function listEvidence(fieldReportId: string): EvidenceMeta[] {
  return st(`SELECT ${META_COLS} FROM evidence_files WHERE field_report_id = ? ORDER BY uploaded_at, rowid`)
    .all(fieldReportId) as EvidenceMeta[];
}

/** Reviewer-only fetch of private bytes; never exposed through public routes.
 *  Reads through the storage seam first (fs driver), falling back to the
 *  DB BLOB for sqlite-resident and legacy rows. */
export function readEvidence(id: string): { meta: EvidenceMeta; bytes: Buffer } | null {
  const row = st(
    `SELECT ${META_COLS}, data FROM evidence_files WHERE id = ?`,
  ).get(id) as (EvidenceRow & { data: Buffer | null }) | undefined;
  if (!row) return null;
  const bytes = readMediaBytes(id) ?? row.data ?? null;
  if (!bytes) return null;
  return { meta: rowToMeta(row), bytes };
}
