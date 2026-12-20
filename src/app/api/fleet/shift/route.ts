import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { isDriverOnline, setDriverOnline } from "@/lib/lifecycle";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ isOnline: isDriverOnline(session.id) });
}

export async function PATCH(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "fleet_operator") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await req.json();
  const isOnline = setDriverOnline(session.id, Boolean(body.isOnline));
  return NextResponse.json({ isOnline });
}
