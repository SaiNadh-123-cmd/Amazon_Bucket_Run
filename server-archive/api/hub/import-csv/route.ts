import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { findCompanyById } from "@/lib/data";
import {
  addCustomTruck,
  addOnboardingInvite,
  listOnboardingInvites,
  parseCsvRows,
} from "@/lib/lifecycle";
import type { WorkerTypeLower } from "@/types/domain";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ invites: listOnboardingInvites(session.companyId) });
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "volunteer_donor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const company = await findCompanyById(session.companyId);
  const orgCode = company?.company_code || "988573";

  const body = await req.json();
  const csvText = String(body.csvText || "");
  const rows = parseCsvRows(csvText);

  if (rows.length === 0) {
    return NextResponse.json(
      { error: "CSV must include a header row and at least one data row." },
      { status: 400 }
    );
  }

  let trucksAdded = 0;
  let workersInvited = 0;

  for (const row of rows) {
    const truckCode = row.vehicle_code || row.truck || row.truck_code || row.plate;
    const workerEmail = row.email;
    const workerName = row.name || row.full_name;
    const rawRole = (row.role || row.worker_type || "driver").toLowerCase();

    if (truckCode) {
      addCustomTruck({
        companyId: session.companyId,
        vehicleCode: truckCode,
        healthPct: row.health_pct ? Number(row.health_pct) : 95,
        status: "Available",
      });
      trucksAdded += 1;
    }

    if (workerEmail && workerEmail.includes("@")) {
      const workerType: WorkerTypeLower = rawRole.includes("maint")
        ? "maintainer"
        : rawRole.includes("dist")
        ? "distributor"
        : "driver";
      addOnboardingInvite({
        companyId: session.companyId,
        fullName: workerName || workerEmail.split("@")[0],
        email: workerEmail,
        workerType,
        orgCode,
      });
      workersInvited += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    trucksAdded,
    workersInvited,
    invites: listOnboardingInvites(session.companyId),
    orgCode,
  });
}
