import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

const secretString =
  process.env.JWT_SECRET?.trim() || "ags-dev-secret-change-in-production-988573";

function getRoleDashboard(role: string | undefined): string {
  if (role === "supplier") return "/dashboard/supplier";
  if (role === "worker") return "/dashboard/worker";
  return "/dashboard/consumer";
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("ags_session")?.value;

  if (!token) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/";
    loginUrl.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(loginUrl);
  }

  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secretString)
    );
    const role = String(payload.role || "consumer");
    const expected = getRoleDashboard(role);

    if (
      pathname.startsWith("/dashboard/") &&
      pathname !== expected &&
      !pathname.startsWith(`${expected}/`)
    ) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = expected;
      return NextResponse.redirect(targetUrl);
    }

    return NextResponse.next();
  } catch {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/";
    const response = NextResponse.redirect(loginUrl);
    response.cookies.set("ags_session", "", { path: "/", maxAge: 0 });
    return response;
  }
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
