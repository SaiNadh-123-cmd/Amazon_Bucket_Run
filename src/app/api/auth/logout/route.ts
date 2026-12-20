import { NextResponse } from "next/server";
import { signOutWithSupabase } from "@/lib/auth";

export async function POST() {
  await signOutWithSupabase();
  const res = NextResponse.json({ ok: true });
  return res;
}
