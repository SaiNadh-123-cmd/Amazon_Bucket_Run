import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getDashboardPathForRole,
  signSessionToken,
} from "@/lib/auth";
import { findUserByEmail } from "@/lib/data";
import { syncEventToAwsBackend } from "@/lib/services/aws-sync";
import type { Role, SessionUser } from "@/types/domain";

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

    const user = await findUserByEmail(email);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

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

    const sessionUser: SessionUser = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      workerType: user.worker_type,
      companyId: user.company_id,
      companyName: user.company_name,
    };

    const token = await signSessionToken(sessionUser);
    const redirectTo = getDashboardPathForRole(user.role);

    void syncEventToAwsBackend("user_login", {
      userId: user.id,
      role: user.role,
      companyId: user.company_id,
    });

    const res = NextResponse.json({
      user: { ...sessionUser, companyCode: user.role === "supplier" ? user.company_code : undefined },
      redirectTo,
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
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
