import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { findCompanyById, getApiModeStatus } from "@/lib/data";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const company = await findCompanyById(session.companyId);
  const apiStatus = await getApiModeStatus();

  return NextResponse.json({
    user: {
      ...session,
      companyName: company?.name ?? session.companyName,
      companyCode: session.role === "supplier" ? company?.company_code : undefined,
    },
    apiStatus,
  });
}
