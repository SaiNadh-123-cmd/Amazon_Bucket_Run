import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { markNotificationRead } from "@/lib/data";

export async function PATCH(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  await markNotificationRead(id, session.companyId);
  return NextResponse.json({ ok: true });
}
