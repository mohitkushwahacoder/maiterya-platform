import { usersDb, touchLastSeen, listNotifications, markAllRead } from "@core/repos/platform";
import { requireStaff } from "@core/auth/session";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/users/me — profile + roles + notification centre (docs/12 §2.3). */
export async function GET(req: Request) {
  const user = await requireStaff(req);
  if (!user) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Not signed in.", details: [] } },
      { status: 401 },
    );
  }
  touchLastSeen(user.id);
  const rec = usersDb().get(user.id);
  const notifications = listNotifications(user.id);
  return ok({
    profile: rec
      ? { id: rec.id, email: rec.email, name: rec.name, roles: rec.roles, preferredLanguage: rec.preferredLanguage, status: rec.status }
      : { id: user.id, roles: user.roles },
    notifications,
  });
}

/** POST /api/v1/users/me — mark all notifications read (P1 notification centre). */
export async function POST(req: Request) {
  const user = await requireStaff(req);
  if (!user) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Not signed in.", details: [] } },
      { status: 401 },
    );
  }
  markAllRead(user.id);
  return ok({ read: true });
}
