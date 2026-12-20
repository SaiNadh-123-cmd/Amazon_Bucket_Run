import { NextResponse } from "next/server";
import {
  DEFAULT_ARO_ORG_CODE,
  signUpWithSupabase,
  getDashboardPathForRole,
} from "@/lib/auth";
import type { Role, WorkerTypeLower } from "@/types/domain";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const rawRole = String(body.role || "shelter_recipient").trim().toLowerCase();
    const role: Role =
      rawRole === "driver"
        ? "fleet_operator"
        : rawRole === "volunteer"
        ? "volunteer_donor"
        : (rawRole as Role);
    const workerTypeRaw = String(body.workerType || "driver").trim().toLowerCase();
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
    if (!["shelter_recipient", "volunteer_donor", "fleet_operator"].includes(role)) {
      return NextResponse.json({ error: "Invalid account role." }, { status: 400 });
    }

    let resolvedCompanyId = companyId;
    let resolvedCompanyCode = companyCode;

    if (role === "volunteer_donor" && isNewCompany) {
      if (!newCompanyName) {
        return NextResponse.json(
          { error: "New Civic Donation Hub name is required." },
          { status: 400 }
        );
      }
      const codeToUse = newCompanyCode || String(Math.floor(100000 + Math.random() * 900000));
      if (!/^\d{6}$/.test(codeToUse)) {
        return NextResponse.json(
          { error: "Hub code must be exactly 6 digits." },
          { status: 400 }
        );
      }
      const { createCompany } = await import("@/lib/data");
      const company = await createCompany(newCompanyName, codeToUse);
      resolvedCompanyId = company.id;
      resolvedCompanyCode = company.company_code;
    } else if (companyCode === DEFAULT_ARO_ORG_CODE) {
      // Always accept the default ARO organization code '988573' even if companies table is unseeded/RLS-restricted
      resolvedCompanyCode = DEFAULT_ARO_ORG_CODE;
      try {
        const { findCompanyByCode } = await import("@/lib/data");
        const aroCompany = await findCompanyByCode(DEFAULT_ARO_ORG_CODE);
        resolvedCompanyId = aroCompany?.id || companyId || "comp-aro-988573";
      } catch {
        resolvedCompanyId = companyId || "comp-aro-988573";
      }
    } else if (role === "fleet_operator") {
      if (!companyCode) {
        return NextResponse.json(
          { error: "Organization code is required for Fleet Operators (ARO demo: 988573)." },
          { status: 400 }
        );
      }
      const { findCompanyByCode } = await import("@/lib/data");
      const resolvedCompany = await findCompanyByCode(companyCode);
      if (!resolvedCompany) {
        return NextResponse.json(
          {
            error: `Invalid organization code "${companyCode}". Check with your Hub coordinator (Demo ARO code: 988573).`,
          },
          { status: 400 }
        );
      }
      resolvedCompanyId = resolvedCompany.id;
      resolvedCompanyCode = String(resolvedCompany.company_code).trim();
    } else {
      if (!companyId) {
        return NextResponse.json(
          { error: "Please select a registered hub/organization." },
          { status: 400 }
        );
      }
      if (!companyCode) {
        return NextResponse.json(
          { error: "Organization code is required to verify membership." },
          { status: 400 }
        );
      }
      const { findCompanyById } = await import("@/lib/data");
      const selected = await findCompanyById(companyId);
      if (!selected) {
        return NextResponse.json({ error: "Selected organization not found." }, { status: 404 });
      }
      if (String(selected.company_code).trim() !== companyCode) {
        return NextResponse.json(
          {
            error: `Organization code does not match ${selected.name}. (Demo ARO code: 988573)`,
          },
          { status: 400 }
        );
      }
      resolvedCompanyId = selected.id;
      resolvedCompanyCode = String(selected.company_code).trim();
    }

    const workerType: WorkerTypeLower | null =
      role === "fleet_operator" && ["driver", "maintainer", "distributor"].includes(workerTypeRaw)
        ? (workerTypeRaw as WorkerTypeLower)
        : role === "fleet_operator"
        ? "driver"
        : null;

    const result = await signUpWithSupabase({
      fullName,
      email,
      password,
      role,
      workerType,
      companyId: resolvedCompanyId,
      companyCode: resolvedCompanyCode,
      orgCode: resolvedCompanyCode,
    });

    if (result.error || !result.user) {
      return NextResponse.json(
        { error: result.error ?? "Unable to create account right now. Please try again." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        user: {
          ...result.user,
          companyCode: role === "volunteer_donor" ? resolvedCompanyCode : undefined,
        },
        redirectTo: result.redirectTo ?? getDashboardPathForRole(role),
        createdCompany:
          role === "volunteer_donor" && isNewCompany
            ? { name: newCompanyName, companyCode: resolvedCompanyCode }
            : null,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unable to create account right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
