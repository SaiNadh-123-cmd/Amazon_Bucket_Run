import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function getRoleDashboard(role: string | undefined): string {
  if (role === "volunteer_donor") return "/dashboard/hub";
  if (role === "fleet_operator") return "/dashboard/fleet";
  return "/dashboard/shelter";
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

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

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const role = (profile?.role || user.user_metadata?.role) as string | undefined;
  if (!role || !["shelter_recipient", "volunteer_donor", "fleet_operator"].includes(role)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/";
    return NextResponse.redirect(loginUrl);
  }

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

  return response;
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
