import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getDashboardPathForRole,
  signSessionToken,
} from "@/lib/auth";
import {
  ConflictError,
  ValidationError,
  createCompany,
  createUser,
  findCompanyByCode,
  findCompanyById,
} from "@/lib/data";
import { syncEventToAwsBackend } from "@/lib/services/aws-sync";
import type { Role, SessionUser, WorkerTypeLower } from "@/types/domain";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "consumer").toLowerCase() as Role;
    const workerTypeRaw = String(body.workerType || "driver").toLowerCase();
    const companyId = String(body.companyId || "").trim();
    const companyCode = String(body.companyCode || "").trim();
    const isNewCompany = Boolean(body.isNewCompany);
    const newCompanyName = String(body.newCompanyName || "").trim();
    const newCompanyCode = String(body.newCompanyCode || "").trim();

    if (!fullName || fullName.length < 2) {
      return NextResponse.json({ error: "Full name is required." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }
    if (!["consumer", "supplier", "worker"].includes(role)) {
      return NextResponse.json({ error: "Invalid account role." }, { status: 400 });
    }

    let resolvedCompany;

    if (role === "supplier" && isNewCompany) {
      if (!newCompanyName) {
        return NextResponse.json(
          { error: "New company name is required." },
          { status: 400 }
        );
      }
      const codeToUse =
        newCompanyCode || String(Math.floor(100000 + Math.random() * 900000));
      if (!/^\d{6}$/.test(codeToUse)) {
        return NextResponse.json(
          { error: "Company code must be exactly 6 digits." },
          { status: 400 }
        );
      }
      resolvedCompany = await createCompany(newCompanyName, codeToUse);
    } else if (role === "worker") {
      if (!companyCode) {
        return NextResponse.json(
          { error: "Company code is required for workers (e.g., 988573 for AGS)." },
          { status: 400 }
        );
      }
      resolvedCompany = await findCompanyByCode(companyCode);
      if (!resolvedCompany) {
        return NextResponse.json(
          { error: `Invalid company code "${companyCode}". Check with your Supplier (Demo AGS code: 988573).` },
          { status: 400 }
        );
      }
    } else {
      // Consumer or existing Supplier joining a registered company
      if (!companyId) {
        return NextResponse.json(
          { error: "Please select a company from the dropdown." },
          { status: 400 }
        );
      }
      if (!companyCode) {
        return NextResponse.json(
          { error: "Company code is required to verify membership." },
          { status: 400 }
        );
      }
      const selected = await findCompanyById(companyId);
      if (!selected) {
        return NextResponse.json({ error: "Selected company not found." }, { status: 404 });
      }
      if (selected.company_code !== companyCode) {
        return NextResponse.json(
          {
            error: `Company code does not match ${selected.name}. (Demo AGS code: 988573)`,
          },
          { status: 400 }
        );
      }
      resolvedCompany = selected;
    }

    const workerType: WorkerTypeLower | null =
      role === "worker" && ["driver", "maintainer", "distributor"].includes(workerTypeRaw)
        ? (workerTypeRaw as WorkerTypeLower)
        : role === "worker"
        ? "driver"
        : null;

    const user = await createUser({
      fullName,
      email,
      password,
      role,
      workerType,
      companyId: resolvedCompany.id,
    });

    const sessionUser: SessionUser = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      workerType: user.worker_type,
      companyId: resolvedCompany.id,
      companyName: resolvedCompany.name,
    };

    const token = await signSessionToken(sessionUser);
    const redirectTo = getDashboardPathForRole(user.role);

    void syncEventToAwsBackend("user_signup", {
      userId: user.id,
      role: user.role,
      workerType: user.worker_type,
      companyId: resolvedCompany.id,
      newCompany: role === "supplier" && isNewCompany,
    });

    const res = NextResponse.json(
      {
        user: {
          ...sessionUser,
          companyCode: role === "supplier" ? resolvedCompany.company_code : undefined,
        },
        redirectTo,
        createdCompany:
          role === "supplier" && isNewCompany
            ? { name: resolvedCompany.name, companyCode: resolvedCompany.company_code }
            : null,
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return res;
  } catch (err) {
    if (err instanceof ConflictError || err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Signup error:", err);
    return NextResponse.json(
      { error: "Unable to create account right now. Please try again." },
      { status: 500 }
    );
  }
}
