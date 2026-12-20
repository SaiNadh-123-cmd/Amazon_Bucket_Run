import { NextResponse } from "next/server";
import { getSupabaseUser } from "@/lib/auth";

export async function GET() {
  const user = await getSupabaseUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  return NextResponse.json({
    user: {
      ...user,
      companyName: user.companyName,
      companyCode: user.role === "volunteer_donor" ? user.companyCode : undefined,
    },
    apiStatus: {
      database: "postgres",
      weather: "demo",
      gemini: "demo",
      maps: "demo",
      awsSync: "demo",
    },
  });
}
