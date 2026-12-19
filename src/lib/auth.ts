import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Role, SessionUser, WorkerTypeLower } from "@/types/domain";

export const SESSION_COOKIE_NAME = "ags_session";

const secretString =
  process.env.JWT_SECRET?.trim() || "ags-dev-secret-change-in-production-988573";

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(secretString);
}

export async function signSessionToken(payload: SessionUser): Promise<string> {
  return new SignJWT({
    id: payload.id,
    fullName: payload.fullName,
    email: payload.email,
    role: payload.role,
    workerType: payload.workerType,
    companyId: payload.companyId,
    companyName: payload.companyName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.id !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.companyId !== "string"
    ) {
      return null;
    }

    return {
      id: payload.id,
      fullName: (payload.fullName as string) || payload.email.split("@")[0],
      email: payload.email,
      role: payload.role as Role,
      workerType: (payload.workerType as WorkerTypeLower | null) ?? null,
      companyId: payload.companyId,
      companyName: (payload.companyName as string) || "AGS",
    };
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function getDashboardPathForRole(role: Role): string {
  if (role === "supplier") return "/dashboard/supplier";
  if (role === "worker") return "/dashboard/worker";
  return "/dashboard/consumer";
}
