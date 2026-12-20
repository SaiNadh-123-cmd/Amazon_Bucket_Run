import { createSupabaseServerClient } from "@/lib/supabase";
import type { Role, SessionUser, WorkerTypeLower } from "@/types/domain";

export const SESSION_COOKIE_NAME = "aro_session";

/**
 * Supabase-backed session user type. Mirrors the previous SessionUser
 * but is sourced directly from supabase.auth + public.profiles.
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

  // Fetch the profile row (which contains role, company_id, etc.)
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, worker_type, company_id, company_code"
    )
    .eq("id", user.id)
    .single();

  if (profileError || !profile) return null;

  // Resolve company name
  let companyName = "ARO";
  let companyId = profile.company_id;
  if (companyId) {
    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", companyId)
      .single();
    if (company) companyName = company.name;
  }

  return {
    id: profile.id,
    fullName: profile.full_name,
    email: profile.email,
    role: profile.role as Role,
    workerType: (profile.worker_type as WorkerTypeLower) ?? null,
    companyId,
    companyName,
    companyCode: profile.role === "volunteer_donor" ? profile.company_code : undefined,
  };
}

/**
 * Sign in with email + password via Supabase Auth.
 * Sets the Supabase session cookie so subsequent server calls are authenticated.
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
    return { user: null, error: error?.message ?? "Invalid email or password." };
  }

  // Fetch profile to build session user
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, worker_type, company_id, company_code"
    )
    .eq("id", data.user.id)
    .single();

  if (profileError || !profile) {
    return { user: null, error: "Profile not found for this account." };
  }

  let companyName = "ARO";
  let companyId = profile.company_id;
  if (companyId) {
    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", companyId)
      .single();
    if (company) companyName = company.name;
  }

  const sessionUser: SupabaseSessionUser = {
    id: profile.id,
    fullName: profile.full_name,
    email: profile.email,
    role: profile.role as Role,
    workerType: (profile.worker_type as WorkerTypeLower) ?? null,
    companyId,
    companyName,
    companyCode:
      profile.role === "volunteer_donor" ? profile.company_code : undefined,
  };

  const redirectTo = getDashboardPathForRole(sessionUser.role);

  return {
    user: sessionUser,
    error: null,
    redirectTo,
  };
}

/**
 * Sign up with email + password via Supabase Auth.
 * Passes full_name, role, and org_code in options.data so the database
 * trigger automatically inserts a row into public.profiles.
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

  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim().toLowerCase(),
    password: params.password,
    options: {
      data: {
        full_name: params.fullName.trim(),
        role: params.role,
        worker_type: params.workerType ?? null,
        company_id: params.companyId,
        org_code: params.orgCode ?? "988573",
      },
    },
  });

  if (error || !data.user) {
    return { user: null, error: error?.message ?? "Unable to create account." };
  }

  // After sign-up, the profile should exist (created by DB trigger).
  // Fetch it to build the session user.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, worker_type, company_id, company_code"
    )
    .eq("id", data.user.id)
    .single();

  if (profileError || !profile) {
    // Profile may not be created yet (trigger async). Return minimal info.
    return {
      user: {
        id: data.user.id,
        fullName: params.fullName.trim(),
        email: params.email.trim().toLowerCase(),
        role: params.role,
        workerType: params.workerType ?? null,
        companyId: params.companyId,
        companyName: "ARO",
        companyCode: params.companyCode,
      },
      error: null,
      redirectTo: getDashboardPathForRole(params.role),
    };
  }

  let companyName = "ARO";
  let companyId = profile.company_id;
  if (companyId) {
    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", companyId)
      .single();
    if (company) companyName = company.name;
  }

  const sessionUser: SupabaseSessionUser = {
    id: profile.id,
    fullName: profile.full_name,
    email: profile.email,
    role: profile.role as Role,
    workerType: (profile.worker_type as WorkerTypeLower) ?? null,
    companyId,
    companyName,
    companyCode:
      profile.role === "volunteer_donor" ? profile.company_code : undefined,
  };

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
  return { error: error?.message ?? null };
}

/**
 * Get dashboard path for a given role.
 */
export function getDashboardPathForRole(role: Role): string {
  if (role === "volunteer_donor") return "/dashboard/hub";
  if (role === "fleet_operator") return "/dashboard/fleet";
  return "/dashboard/shelter";
}

/**
 * Legacy-compatible wrapper: returns a SessionUser-shaped object from Supabase.
 * Kept for any remaining code that still imports the old auth module.
 */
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

// Backward-compatible alias
export const getSessionFromCookies = getSessionFromCookiesLegacy;

export type { SessionUser } from "@/types/domain";
