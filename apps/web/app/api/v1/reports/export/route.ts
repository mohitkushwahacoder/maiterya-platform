import { requireStaff } from "@core/auth/session";
import { listPrograms } from "@core/repos/programs";
import { st } from "@db/client";
import { rateLimit, tooMany } from "@core/http/rate-limit";

export const dynamic = "force-dynamic";

/** GET /api/v1/reports/export?from&to&program — CSV export of the program
 * performance aggregate (same filtered query as the Reports page). */

function csvEscape(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return Response.json({ error: { code: "FORBIDDEN", message: "Sign in first.", details: [] } }, { status: 401 });
  }

  const url = new URL(req.url);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("from") ?? "") ? url.searchParams.get("from")! : "1970-01-01";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("to") ?? "") ? url.searchParams.get("to")! : "2999-12-31";
  const programFilter = url.searchParams.get("program");

  // scope: coordinators export their geography only
  const scopeStates = user.scopes
    .filter((s) => s.type === "state" || s.type === "district")
    .map((s) => s.ref?.split("-")[0])
    .filter(Boolean) as string[];
  const scoped = scopeStates.length > 0 && !user.roles.some((r) => ["programme_manager", "admin", "super_admin"].includes(r));
  const stateFilter = scoped ? ` AND fr.state_id IN (${scopeStates.map(() => "?").join(",")})` : "";
  const scopeParams = scoped ? scopeStates : [];
  const pFilter = programFilter ? " AND fr.project_id = ?" : "";
  const pParams = programFilter ? [programFilter] : [];

  const byProgram = st(
    `SELECT fr.project_id AS programId, COUNT(*) AS reports,
            CAST(COALESCE(SUM(fr.attendance_children), 0) AS INTEGER) AS children,
            CAST(COALESCE(SUM(fr.attendance_adults), 0) AS INTEGER) AS adults,
            CAST(COALESCE(SUM(fr.volunteer_hours), 0) AS INTEGER) AS hours
     FROM field_reports fr
     WHERE fr.status = 'approved' AND fr.activity_date BETWEEN ? AND ?${stateFilter}${pFilter}
     GROUP BY fr.project_id ORDER BY hours DESC`,
  ).all(from, to, ...scopeParams, ...pParams) as {
    programId: string; reports: number; children: number; adults: number; hours: number;
  }[];

  const programs = listPrograms();
  const rows: string[][] = [["program", "reports", "children_reached", "adults_reached", "volunteer_hours"]];
  for (const r of byProgram) {
    rows.push([
      programs.find((p) => p.id === r.programId)?.title ?? r.programId,
      String(r.reports), String(r.children), String(r.adults), String(r.hours),
    ]);
  }
  const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n") + "\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="maiterya-report-${from}_${to}${programFilter ? `_${programFilter}` : ""}.csv"`,
    },
  });
}
