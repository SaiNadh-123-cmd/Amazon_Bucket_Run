import { NextResponse } from "next/server";
import {
  signInWithSupabase,
  getDashboardPathForRole,
} from "@/lib/auth";
import type { Role } from "@/types/domain";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const selectedRole = body.role ? (String(body.role).toLowerCase() as Role) : undefined;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const result = await signInWithSupabase(email, password);
    if (result.error || !result.user) {
      return NextResponse.json(
        { error: result.error ?? "Invalid email or password." },
        { status: 401 }
      );
    }

    const user = result.user;

    if (selectedRole && user.role !== selectedRole) {
      return NextResponse.json(
        {
          error: `This account is registered under the ${user.role.toUpperCase()} role. Please switch to the ${
            user.role.charAt(0).toUpperCase() + user.role.slice(1)
          } tab to sign in.`,
        },
        { status: 403 }
      );
    }

    const redirectTo = result.redirectTo ?? getDashboardPathForRole(user.role);

    const res = NextResponse.json({
      user: {
        ...user,
        companyCode: user.role === "volunteer_donor" ? user.companyCode : undefined,
      },
      redirectTo,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
