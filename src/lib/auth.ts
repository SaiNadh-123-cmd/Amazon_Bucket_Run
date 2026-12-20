import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase";
import type { Role, SessionUser, WorkerTypeLower } from "@/types/domain";

export const SESSION_COOKIE_NAME = "aro_session";
export const DEFAULT_ARO_ORG_CODE = "988573";

/**
 * Supabase-backed session user type. Sourced from supabase.auth + public.profiles,
 * with graceful metadata fallback so logins never hard-fail on missing/mismatched profile rows.
 */
export interface SupabaseSessionUser {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  workerType: WorkerTypeLower | null;
  companyId: string;
  companyName: string;
  companyCode?: string;
}

function normalizeRole(raw: unknown): Role {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "volunteer_donor" || val === "volunteer" || val === "supplier") {
    return "volunteer_donor";
  }
  if (val === "fleet_operator" || val === "driver" || val === "worker") {
    return "fleet_operator";
  }
  return "shelter_recipient";
}

function normalizeWorkerType(raw: unknown, rawRole: unknown): WorkerTypeLower | null {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "driver" || val === "maintainer" || val === "distributor") {
    return val;
  }
  if (String(rawRole || "").trim().toLowerCase() === "driver") {
    return "driver";
  }
  return null;
}

function formatSupabaseError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  if (!error) return fallback;
  const code = error.code ? `${error.code}: ` : "";
  return `${code}${error.message || fallback}`;
}

async function resolveProfileWithFallback(
  user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  }
): Promise<SupabaseSessionUser> {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const email = (user.email || "").trim().toLowerCase();
  const meta = user.user_metadata || {};

  // 1. Primary lookup by auth user ID
  let profile: {
    id: string;
    full_name?: string | null;
    email?: string | null;
    role?: string | null;
    worker_type?: string | null;
    company_id?: string | null;
    company_code?: string | null;
    org_code?: string | null;
  } | null = null;

  const byId = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (byId.data) {
    profile = byId.data;
  }

  // 2. Fallback: case-insensitive email lookup (handles pre-seeded rows or ID mismatches)
  if (!profile && email) {
    const byEmail = await supabase
      .from("profiles")
      .select("*")
      .ilike("email", email)
      .maybeSingle();
    if (byEmail.data) {
      profile = byEmail.data;
    } else {
      const adminByEmail = await admin
        .from("profiles")
        .select("*")
        .ilike("email", email)
        .maybeSingle();
      if (adminByEmail.data) {
        profile = adminByEmail.data;
      }
    }
  }

  const fallbackRole = normalizeRole(meta.role);
  const fallbackWorkerType =
    fallbackRole === "fleet_operator"
      ? normalizeWorkerType(meta.worker_type, meta.role) ?? "driver"
      : null;
  const fallbackFullName =
    String(meta.full_name || "").trim() || email.split("@")[0] || "ARO User";
  const fallbackOrgCode =
    String(meta.org_code || meta.company_code || DEFAULT_ARO_ORG_CODE).trim() ||
    DEFAULT_ARO_ORG_CODE;

  // 3. If profile is still missing, upsert one from user_metadata (best effort)
  if (!profile) {
    const upsertPayload: Record<string, unknown> = {
      id: user.id,
      email,
      full_name: fallbackFullName,
      role: fallbackRole,
      worker_type: fallbackWorkerType,
      company_code: fallbackOrgCode,
    };
    if (meta.company_id) {
      upsertPayload.company_id = String(meta.company_id);
    }

    const { data: upserted } = await admin
      .from("profiles")
      .upsert(upsertPayload, { onConflict: "id" })
      .select("*")
      .maybeSingle();

    if (upserted) {
      profile = upserted;
    }
  }

  const role = normalizeRole(profile?.role ?? fallbackRole);
  const workerType =
    role === "fleet_operator"
      ? normalizeWorkerType(profile?.worker_type ?? meta.worker_type, profile?.role ?? meta.role) ??
        "driver"
      : null;

  const companyId = String(profile?.company_id ?? meta.company_id ?? "comp-aro-988573");
  const companyCode = String(
    profile?.company_code ?? profile?.org_code ?? fallbackOrgCode
  ).trim();

  let companyName = "ARO";
  if (companyId) {
    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", companyId)
      .maybeSingle();
    if (company?.name) companyName = company.name;
  }

  return {
    id: profile?.id || user.id,
    fullName: String(profile?.full_name || fallbackFullName),
    email: String(profile?.email || email),
    role,
    workerType,
    companyId,
    companyName,
    companyCode: role === "volunteer_donor" ? companyCode : undefined,
  };
}

/**
 * Ensures a row exists in public.drivers when a driver signs up or logs in.
 */
export async function ensureDriverRecord(params: {
  userId: string;
  fullName: string;
  email: string;
  companyId?: string;
}) {
  try {
    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("drivers")
      .select("id")
      .or(`user_id.eq.${params.userId},id.eq.${params.userId}`)
      .maybeSingle();

    if (existing) return;

    await admin.from("drivers").insert({
      user_id: params.userId,
      full_name: params.fullName,
      email: params.email,
      company_id: params.companyId || null,
      status: "available",
      shift_status: "online",
      avg_speed_kmh: 30,
      current_lat: 47.4167,
      current_lng: -122.2448,
    });
  } catch {
    // Non-fatal if schema/RLS differs; signup still succeeds
  }
}

/**
 * Get the current authenticated user from Supabase (server-side).
 * Returns null when there is no valid session.
 */
export async function getSupabaseUser(): Promise<SupabaseSessionUser | null> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  return resolveProfileWithFallback(user);
}

/**
 * Sign in with email + password via Supabase Auth.
 */
export async function signInWithSupabase(
  email: string,
  password: string
): Promise<{ user: SupabaseSessionUser | null; error: string | null; redirectTo?: string }> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.user) {
    return {
      user: null,
      error: formatSupabaseError(error, "Invalid email or password."),
    };
  }

  const sessionUser = await resolveProfileWithFallback(data.user);

  if (sessionUser.role === "fleet_operator" && sessionUser.workerType === "driver") {
    await ensureDriverRecord({
      userId: data.user.id,
      fullName: sessionUser.fullName,
      email: sessionUser.email,
      companyId: sessionUser.companyId,
    });
  }

  return {
    user: sessionUser,
    error: null,
    redirectTo: getDashboardPathForRole(sessionUser.role),
  };
}

/**
 * Sign up with email + password via Supabase Auth.
 * Passes full_name, role, worker_type, and org_code in options.data so the DB
 * trigger automatically creates public.profiles. Also ensures public.drivers row for drivers.
 */
export async function signUpWithSupabase(params: {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  workerType: WorkerTypeLower | null;
  companyId: string;
  companyCode?: string;
  orgCode?: string;
}): Promise<{
  user: SupabaseSessionUser | null;
  error: string | null;
  redirectTo?: string;
}> {
  const supabase = await createSupabaseServerClient();
  const orgCode = String(
    params.orgCode || params.companyCode || DEFAULT_ARO_ORG_CODE
  ).trim();

  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim().toLowerCase(),
    password: params.password,
    options: {
      data: {
        full_name: params.fullName.trim(),
        role: params.role,
        worker_type: params.workerType ?? null,
        company_id: params.companyId || null,
        org_code: orgCode,
      },
    },
  });

  if (error || !data.user) {
    return {
      user: null,
      error: formatSupabaseError(error, "Unable to create account."),
    };
  }

  const sessionUser = await resolveProfileWithFallback(data.user);

  if (params.role === "fleet_operator" && (params.workerType === "driver" || !params.workerType)) {
    await ensureDriverRecord({
      userId: data.user.id,
      fullName: params.fullName.trim(),
      email: params.email.trim().toLowerCase(),
      companyId: params.companyId,
    });
  }

  return {
    user: sessionUser,
    error: null,
    redirectTo: getDashboardPathForRole(sessionUser.role),
  };
}

/**
 * Sign out the current user from Supabase.
 */
export async function signOutWithSupabase(): Promise<{ error: string | null }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  return { error: error ? formatSupabaseError(error, "Failed to sign out.") : null };
}

/**
 * Get dashboard path for a given role.
 */
export function getDashboardPathForRole(role: Role): string {
  if (role === "volunteer_donor") return "/dashboard/hub";
  if (role === "fleet_operator") return "/dashboard/fleet";
  return "/dashboard/shelter";
}

export async function getSessionFromCookiesLegacy(): Promise<SessionUser | null> {
  const user = await getSupabaseUser();
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    workerType: user.workerType,
    companyId: user.companyId,
    companyName: user.companyName,
  };
}

export const getSessionFromCookies = getSessionFromCookiesLegacy;

export type { SessionUser } from "@/types/domain";
