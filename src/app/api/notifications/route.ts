import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { listScopedNotifications, markAllNotificationsRead } from "@/lib/data";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const notifications = await listScopedNotifications(
    session.companyId,
    session.role,
    session.id
  );
  return NextResponse.json({
    notifications,
    unreadCount: notifications.filter((n) => !n.is_read).length,
  });
}

export async function PATCH() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await markAllNotificationsRead(session.companyId, session.role, session.id);
  return NextResponse.json({ ok: true });
}
