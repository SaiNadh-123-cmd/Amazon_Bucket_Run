import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function normalizeRole(raw: unknown): "volunteer_donor" | "fleet_operator" | "shelter_recipient" {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "volunteer_donor" || val === "volunteer" || val === "supplier") {
    return "volunteer_donor";
  }
  if (
    val === "fleet_operator" ||
    val === "driver" ||
    val === "maintainer" ||
    val === "distributor" ||
    val === "worker"
  ) {
    return "fleet_operator";
  }
  return "shelter_recipient";
}

function getRoleDashboard(role: string): string {
  const normalized = normalizeRole(role);
  if (normalized === "volunteer_donor") return "/dashboard/hub";
  if (normalized === "fleet_operator") return "/dashboard/fleet";
  return "/dashboard/shelter";
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Instant-load AWS Blanket Run workspace (powered directly by AWS Lambda + DynamoDB)
  if (pathname.startsWith("/dashboard/blanket-run")) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/";
    loginUrl.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(loginUrl);
  }

  let resolvedRole: string | undefined;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role) {
    resolvedRole = profile.role;
  } else if (user.email) {
    const { data: byEmail } = await supabase
      .from("profiles")
      .select("role")
      .ilike("email", user.email)
      .maybeSingle();
    resolvedRole = byEmail?.role;
  }

  const finalRole = normalizeRole(resolvedRole || user.user_metadata?.role);
  const expected = getRoleDashboard(finalRole);

  // Redirect legacy alias paths or mismatched dashboard routes to the canonical role dashboard
  if (
    pathname.startsWith("/dashboard/") &&
    pathname !== expected &&
    !pathname.startsWith(`${expected}/`)
  ) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = expected;
    const redirectRes = NextResponse.redirect(targetUrl);
    for (const cookie of response.cookies.getAll()) {
      redirectRes.cookies.set(cookie);
    }
    return redirectRes;
  }

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
