import { randomUUID } from "node:crypto";
import { st } from "@db/client";
import type { AuthUser } from "../auth/permissions";
import { actorLabel } from "./platform";
import { audit } from "./platform";

/* ── Certificates module (docs/06 §5.5, R3 exit criterion) ──
   Numbered certificate per verified participation (approved field report,
   FR-FLD): sequential numbering, public verification by certificate id so
   third parties can confirm authenticity without contacting the NGO.
   Revocation is immediate and visible on the public verification page. ── */

const nowIso = () => new Date().toISOString();

export interface Certificate {
  id: string;              // public id: MAI-YYYY-NNNNNN
  seq: number;
  userId: string;
  userName: string;
  projectId: string;
  projectTitle: string;
  activityType: string;
  activityDate: string;
  hours: number;
  issuedAt: string;
  issuedBy: string;
  issuedByName: string;
  revokedAt: string | null;
  revokedReason: string | null;
  fieldReportId: string;
}

interface CertRow {
  id: string; seq: number; userId: string; userName: string; projectId: string;
  projectTitle: string; activityType: string; activityDate: string; hours: number;
  issuedAt: string; issuedBy: string; issuedByName: string; revokedAt: string | null;
  revokedReason: string | null; fieldReportId: string;
}

const CERT_COLS = `id, seq, user_id AS userId, user_name AS userName, project_id AS projectId,
  project_title AS projectTitle, activity_type AS activityType, activity_date AS activityDate,
  hours, issued_at AS issuedAt, issued_by AS issuedBy, issued_by_name AS issuedByName,
  revoked_at AS revokedAt, revoked_reason AS revokedReason, field_report_id AS fieldReportId`;

const rowToCert = (r: CertRow): Certificate => ({
  id: r.id, seq: r.seq, userId: r.userId, userName: r.userName,
  projectId: r.projectId, projectTitle: r.projectTitle, activityType: r.activityType,
  activityDate: r.activityDate, hours: r.hours, issuedAt: r.issuedAt,
  issuedBy: r.issuedBy, issuedByName: r.issuedByName, revokedAt: r.revokedAt,
  revokedReason: r.revokedReason, fieldReportId: r.fieldReportId,
});

/**
 * Issue certificates for every listed participant of an APPROVED field report
 * (docs/06 §5.5: "attendance or approved field report"). Idempotent per
 * (report, user): re-running an approval path issues nothing new.
 */
export function issueForFieldReport(
  reportId: string,
  actor: AuthUser,
): { issued: Certificate[]; skipped: number } {
  const report = st(
    `SELECT project_id AS projectId, activity_type AS activityType, activity_date AS activityDate,
            volunteer_hours AS volunteerHours, submitter_id AS submitterId, submitter_name AS submitterName,
            status FROM field_reports WHERE id = ?`,
  ).get(reportId) as
    | { projectId: string; activityType: string; activityDate: string; volunteerHours: number;
        submitterId: string; submitterName: string; status: string }
    | undefined;
  if (!report || report.status !== "approved") return { issued: [], skipped: 0 };

  // certificate recipients: the submitter (field worker who logged the activity)
  // plus any volunteer registered against the report — the demo data model
  // tracks the submitter; participation certificates go to them.
  const existing = st(`SELECT user_id FROM certificates WHERE field_report_id = ?`).all(reportId) as { user_id: string }[];
  const already = new Set(existing.map((e) => e.user_id));
  const issued: Certificate[] = [];

  const insertCert = st(
    `INSERT INTO certificates (id, seq, user_id, user_name, project_id, project_title, activity_type,
       activity_date, hours, issued_at, issued_by, issued_by_name, revoked_at, revoked_reason, field_report_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
  );

  if (!already.has(report.submitterId)) {
    const year = new Date().getFullYear();
    const next = nextSeq();
    const id = `MAI-${year}-${String(next).padStart(6, "0")}`;
    insertCert.run(
      id, next, report.submitterId, report.submitterName, report.projectId,
      report.projectId, report.activityType, report.activityDate, report.volunteerHours,
      nowIso(), actor.id, actorLabel(actor), reportId,
    );
    const cert = st(`SELECT ${CERT_COLS} FROM certificates WHERE id = ?`).get(id) as CertRow;
    issued.push(rowToCert(cert));
    audit(actor, "certificate.issue", "certificate", id,
      `Certificate ${id} issued to ${report.submitterName} for ${report.activityType} on ${report.activityDate}`,
      { after: { reportId, hours: report.volunteerHours } });
  }
  return { issued, skipped: already.size };
}

/** Monotonic sequence: max+1 under a single-process SQLite writer. */
function nextSeq(): number {
  const row = st(`SELECT MAX(seq) AS m FROM certificates`).get() as { m: number | null };
  return (row.m ?? 0) + 1;
}

export function listForUser(userId: string): Certificate[] {
  return st(`SELECT ${CERT_COLS} FROM certificates WHERE user_id = ? ORDER BY issued_at DESC, rowid DESC`)
    .all(userId) as Certificate[];
}

/** Public verification (docs/06 §5.5): anyone can confirm authenticity, no auth. */
export function verifyCertificate(certId: string): Certificate | null {
  const row = st(`SELECT ${CERT_COLS} FROM certificates WHERE id = ?`).get(certId) as CertRow | undefined;
  return row ? rowToCert(row) : null;
}

/** Revocation (e.g. fraudulent report): immediate, visible on verification page. */
export function revokeCertificate(
  certId: string,
  actor: AuthUser,
  reason: string,
): Certificate | null {
  const row = st(`SELECT ${CERT_COLS} FROM certificates WHERE id = ?`).get(certId) as CertRow | undefined;
  if (!row) return null;
  st(`UPDATE certificates SET revoked_at = ?, revoked_reason = ? WHERE id = ?`)
    .run(nowIso(), reason, certId);
  audit(actor, "certificate.revoke", "certificate", certId, `Certificate ${certId} revoked: ${reason}`,
    { before: { revoked: false }, after: { reason } });
  const fresh = st(`SELECT ${CERT_COLS} FROM certificates WHERE id = ?`).get(certId) as CertRow;
  return rowToCert(fresh);
}
