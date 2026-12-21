import { AWS_DB_URL } from "@/lib/aws-blanket-run";

export interface VolunteerRecord {
  volunteerId: string;
  fullName: string;
  email: string;
  role: "volunteer";
  orgCode: string;
  isActive: boolean;
  createdAt: string;
  lastActiveAt: string;
  source?: "dynamodb" | "local-mirror";
}

export interface VolunteerWithHash extends VolunteerRecord {
  passwordHash: string;
  salt: string;
}

export interface VolunteerActionRecord {
  id: string;
  actorName: string;
  actorEmail: string;
  actionType:
    | "donation_added"
    | "needs_updated"
    | "bundle_created"
    | "bundle_claimed"
    | "bundle_released"
    | "bundle_delivered"
    | "place_added"
    | "race_test"
    | "order_accepted"
    | "order_modified"
    | "goods_updated"
    | "truck_dispatched"
    | "autopilot_toggled"
    | "volunteer_registered"
    | "volunteer_login";
  title: string;
  details: string;
  location?: string;
  createdAt: string;
  source?: "dynamodb" | "local-mirror";
}

const STORAGE_KEYS = {
  volunteers: "aws_br_volunteers_v2",
  session: "aws_br_volunteer_session_v2",
  viewed: "aws_br_viewed_volunteer_v2",
  actions: "aws_br_volunteer_actions_v2",
  readTs: "aws_br_volunteer_actions_read_ts_v2",
} as const;

const VOLUNTEER_ORG_CODE = "988573";
const CHANNEL_NAME = "aws_blanket_run_volunteers_channel";

const DEFAULT_VOLUNTEERS: {
  volunteerId: string;
  fullName: string;
  email: string;
  password: string;
  orgCode: string;
}[] = [
  {
    volunteerId: "vol-riya-sharma",
    fullName: "Riya Sharma",
    email: "riya.sharma@amazonrelief.org",
    password: "Volunteer1@2026",
    orgCode: VOLUNTEER_ORG_CODE,
  },
  {
    volunteerId: "vol-aman-sharma",
    fullName: "Aman Sharma",
    email: "aman.sharma@amazonrelief.org",
    password: "Volunteer2@2026",
    orgCode: VOLUNTEER_ORG_CODE,
  },
];

// Legacy email aliases so existing demo credentials seamlessly map to the DynamoDB volunteers
const EMAIL_ALIASES: Record<string, string> = {
  "volunteer1@blanketrun.org": "riya.sharma@amazonrelief.org",
  "volunteer2@blanketrun.org": "aman.sharma@amazonrelief.org",
};

export function normalizeVolunteerName(name?: string | null): string {
  if (!name) return "";
  return name.replace(/\bAman Verma\b/gi, "Aman Sharma").trim();
}

export function normalizeVolunteerEmail(email: string): string {
  const lower = email.trim().toLowerCase();
  return EMAIL_ALIASES[lower] || lower;
}

function broadcastChange(type: "volunteers" | "session" | "actions" | "viewed") {
  if (typeof window === "undefined") return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type, ts: Date.now() });
    ch.close();
  } catch {
    // Fallback to storage event automatically fired across tabs
  }
  window.dispatchEvent(new CustomEvent("aws-br-sync", { detail: { type } }));
}

export function subscribeVolunteerSync(callback: (type: string) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<{ type?: string }>).detail;
    callback(detail?.type || "all");
  };
  const onStorage = (e: StorageEvent) => {
    if (
      e.key === STORAGE_KEYS.volunteers ||
      e.key === STORAGE_KEYS.session ||
      e.key === STORAGE_KEYS.actions ||
      e.key === STORAGE_KEYS.viewed
    ) {
      callback("all");
    }
  };
  let bc: BroadcastChannel | null = null;
  try {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (ev) => callback(ev.data?.type || "all");
  } catch {
    bc = null;
  }
  window.addEventListener("aws-br-sync", onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("aws-br-sync", onCustom);
    window.removeEventListener("storage", onStorage);
    bc?.close();
  };
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Minimal deterministic fallback if crypto.subtle is unavailable
  let h = 2166136261;
  const s = `${salt}:${password}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function makeSalt(): string {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const buf = new Uint8Array(12);
    crypto.getRandomValues(buf);
    return Array.from(buf)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return Math.random().toString(36).slice(2, 14);
}

function stripHash(v: VolunteerWithHash): VolunteerRecord {
  const { passwordHash: _ph, salt: _s, ...rest } = v;
  void _ph;
  void _s;
  return { ...rest, fullName: normalizeVolunteerName(rest.fullName) };
}

function sortVolunteers(list: VolunteerRecord[]): VolunteerRecord[] {
  const order = new Map<string, number>([
    ["riya.sharma@amazonrelief.org", 0],
    ["aman.sharma@amazonrelief.org", 1],
  ]);
  return [...list].sort((a, b) => {
    const oa = order.has(a.email.toLowerCase()) ? order.get(a.email.toLowerCase())! : 100;
    const ob = order.has(b.email.toLowerCase()) ? order.get(b.email.toLowerCase())! : 100;
    if (oa !== ob) return oa - ob;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

async function ensureLocalSeed(): Promise<VolunteerWithHash[]> {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(STORAGE_KEYS.volunteers);
  let list: VolunteerWithHash[] = [];
  if (raw) {
    try {
      list = JSON.parse(raw) as VolunteerWithHash[];
    } catch {
      list = [];
    }
  }
  let changed = false;
  // Rename any legacy Aman Verma record in local mirror
  list = list.map((item) => {
    if (item.fullName === "Aman Verma") {
      changed = true;
      return { ...item, fullName: "Aman Sharma" };
    }
    return item;
  });

  const now = new Date().toISOString();
  for (const def of DEFAULT_VOLUNTEERS) {
    const exists = list.some((v) => v.email.toLowerCase() === def.email.toLowerCase());
    if (!exists) {
      const salt = makeSalt();
      const passwordHash = await hashPassword(def.password, salt);
      list.push({
        volunteerId: def.volunteerId,
        fullName: def.fullName,
        email: def.email,
        role: "volunteer",
        orgCode: def.orgCode,
        isActive: true,
        createdAt: now,
        lastActiveAt: now,
        passwordHash,
        salt,
        source: "local-mirror",
      });
      changed = true;
    }
  }
  if (changed) {
    window.localStorage.setItem(STORAGE_KEYS.volunteers, JSON.stringify(list));
  }
  return list;
}

// Track whether the remote Lambda has the new /volunteers & /actions routes deployed
let remoteVolunteerRoutesSupported: boolean | null = null;

async function tryRemoteJson<T>(
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; routeMissing: boolean }> {
  if (remoteVolunteerRoutesSupported === false && path.startsWith("/volunteers")) {
    return { ok: false, status: 404, data: null, routeMissing: true };
  }
  try {
    const res = await fetch(`${AWS_DB_URL}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    const errMsg =
      json && typeof json === "object" && "error" in json
        ? String((json as { error?: unknown }).error || "")
        : "";
    const routeMissing = res.status === 404 && /route nahi mila|not found/i.test(errMsg);
    if (routeMissing && path.startsWith("/volunteers")) {
      remoteVolunteerRoutesSupported = false;
    } else if (res.ok && path.startsWith("/volunteers")) {
      remoteVolunteerRoutesSupported = true;
    }
    return { ok: res.ok, status: res.status, data: json as T, routeMissing };
  } catch {
    return { ok: false, status: 0, data: null, routeMissing: false };
  }
}

export async function listVolunteers(): Promise<{
  volunteers: VolunteerRecord[];
  backend: "dynamodb" | "local-mirror";
}> {
  const remote = await tryRemoteJson<{ volunteers?: VolunteerRecord[] } | VolunteerRecord[]>(
    "/volunteers"
  );
  if (remote.ok && remote.data) {
    const rows = Array.isArray(remote.data)
      ? remote.data
      : Array.isArray(remote.data.volunteers)
      ? remote.data.volunteers
      : [];
    if (rows.length > 0) {
      return {
        volunteers: sortVolunteers(
          rows.map((v) => ({
            ...v,
            fullName: normalizeVolunteerName(v.fullName),
            source: "dynamodb",
          }))
        ),
        backend: "dynamodb",
      };
    }
  }

  const local = await ensureLocalSeed();
  return {
    volunteers: sortVolunteers(local.filter((v) => v.isActive !== false).map(stripHash)),
    backend: "local-mirror",
  };
}

export function getLoggedInVolunteer(): VolunteerRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.session);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VolunteerRecord;
    if (!parsed?.email || !parsed?.fullName) return null;
    return { ...parsed, fullName: normalizeVolunteerName(parsed.fullName) };
  } catch {
    return null;
  }
}

export function setLoggedInVolunteer(volunteer: VolunteerRecord | null) {
  if (typeof window === "undefined") return;
  if (!volunteer) {
    window.localStorage.removeItem(STORAGE_KEYS.session);
  } else {
    const normalized: VolunteerRecord = {
      ...volunteer,
      fullName: normalizeVolunteerName(volunteer.fullName),
      lastActiveAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(normalized));
  }
  broadcastChange("session");
}

export function getViewedVolunteerName(): string | null {
  if (typeof window === "undefined") return null;
  const val = window.localStorage.getItem(STORAGE_KEYS.viewed);
  return val ? normalizeVolunteerName(val) : null;
}

export function setViewedVolunteerName(name: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEYS.viewed, normalizeVolunteerName(name));
  broadcastChange("viewed");
}

export async function loginVolunteer(
  emailInput: string,
  password: string
): Promise<{ ok: boolean; volunteer?: VolunteerRecord; error?: string; backend?: "dynamodb" | "local-mirror" }> {
  const email = normalizeVolunteerEmail(emailInput);
  if (!email || !password) {
    return { ok: false, error: "Email and password are required." };
  }

  // 1. Try live DynamoDB Lambda endpoint
  const remote = await tryRemoteJson<{ volunteer?: VolunteerRecord; error?: string }>(
    "/volunteers/login",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }
  );
  if (remote.ok && remote.data?.volunteer) {
    const vol: VolunteerRecord = {
      ...remote.data.volunteer,
      fullName: normalizeVolunteerName(remote.data.volunteer.fullName),
      source: "dynamodb",
    };
    setLoggedInVolunteer(vol);
    setViewedVolunteerName(vol.fullName);
    await logVolunteerAction({
      actorName: vol.fullName,
      actorEmail: vol.email,
      actionType: "volunteer_login",
      title: `${vol.fullName} signed in`,
      details: "Authenticated via Amazon DynamoDB volunteer session.",
    });
    return { ok: true, volunteer: vol, backend: "dynamodb" };
  }
  if (!remote.routeMissing && remote.status === 401) {
    return { ok: false, error: remote.data?.error || "Invalid email or password." };
  }

  // 2. Fallback to salted hash verification in synced local mirror
  const local = await ensureLocalSeed();
  const match = local.find((v) => v.email.toLowerCase() === email);
  if (!match) {
    return { ok: false, error: "No volunteer account found for this email." };
  }
  const computed = await hashPassword(password, match.salt);
  if (computed !== match.passwordHash) {
    return { ok: false, error: "Incorrect password. Please try again." };
  }

  const now = new Date().toISOString();
  const updated = local.map((v) =>
    v.volunteerId === match.volunteerId ? { ...v, lastActiveAt: now } : v
  );
  window.localStorage.setItem(STORAGE_KEYS.volunteers, JSON.stringify(updated));

  const vol = stripHash({ ...match, lastActiveAt: now });
  setLoggedInVolunteer(vol);
  setViewedVolunteerName(vol.fullName);
  await logVolunteerAction({
    actorName: vol.fullName,
    actorEmail: vol.email,
    actionType: "volunteer_login",
    title: `${vol.fullName} signed in`,
    details: "Verified volunteer credentials and unlocked dashboard mutations.",
  });
  return { ok: true, volunteer: vol, backend: "local-mirror" };
}

export async function registerVolunteer(input: {
  fullName: string;
  email: string;
  password: string;
  orgCode: string;
}): Promise<{ ok: boolean; volunteer?: VolunteerRecord; error?: string; backend?: "dynamodb" | "local-mirror" }> {
  const fullName = normalizeVolunteerName(input.fullName);
  const email = input.email.trim().toLowerCase();
  const orgCode = input.orgCode.trim();

  if (fullName.length < 2) return { ok: false, error: "Full name is required." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (input.password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }
  if (orgCode !== VOLUNTEER_ORG_CODE) {
    return { ok: false, error: `Invalid organization code. Use ${VOLUNTEER_ORG_CODE} for Volunteer Hub.` };
  }

  // 1. Try live DynamoDB Lambda endpoint
  const remote = await tryRemoteJson<{ volunteer?: VolunteerRecord; error?: string }>(
    "/volunteers/register",
    {
      method: "POST",
      body: JSON.stringify({ fullName, email, password: input.password, orgCode }),
    }
  );
  if (remote.ok && remote.data?.volunteer) {
    const vol: VolunteerRecord = {
      ...remote.data.volunteer,
      fullName: normalizeVolunteerName(remote.data.volunteer.fullName),
      source: "dynamodb",
    };
    setLoggedInVolunteer(vol);
    setViewedVolunteerName(vol.fullName);
    broadcastChange("volunteers");
    await logVolunteerAction({
      actorName: vol.fullName,
      actorEmail: vol.email,
      actionType: "volunteer_registered",
      title: `New volunteer joined: ${vol.fullName}`,
      details: `Registered with org code ${orgCode} and saved to Amazon DynamoDB.`,
    });
    return { ok: true, volunteer: vol, backend: "dynamodb" };
  }
  if (!remote.routeMissing && remote.status === 409) {
    return { ok: false, error: remote.data?.error || "Email already registered." };
  }

  // 2. Synced local mirror fallback
  const local = await ensureLocalSeed();
  if (local.some((v) => v.email.toLowerCase() === email)) {
    return { ok: false, error: "An account with this email already exists." };
  }

  const now = new Date().toISOString();
  const salt = makeSalt();
  const passwordHash = await hashPassword(input.password, salt);
  const newVol: VolunteerWithHash = {
    volunteerId: `vol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fullName,
    email,
    role: "volunteer",
    orgCode,
    isActive: true,
    createdAt: now,
    lastActiveAt: now,
    passwordHash,
    salt,
    source: "local-mirror",
  };
  const next = [...local, newVol];
  window.localStorage.setItem(STORAGE_KEYS.volunteers, JSON.stringify(next));
  const publicVol = stripHash(newVol);
  setLoggedInVolunteer(publicVol);
  setViewedVolunteerName(publicVol.fullName);
  broadcastChange("volunteers");
  await logVolunteerAction({
    actorName: publicVol.fullName,
    actorEmail: publicVol.email,
    actionType: "volunteer_registered",
    title: `New volunteer joined: ${publicVol.fullName}`,
    details: `Registered with org code ${orgCode} — dynamically added to Active Volunteer switcher.`,
  });
  return { ok: true, volunteer: publicVol, backend: "local-mirror" };
}

export async function listVolunteerActions(): Promise<VolunteerActionRecord[]> {
  // 1. Try live DynamoDB endpoint
  const remote = await tryRemoteJson<{ actions?: VolunteerActionRecord[] } | VolunteerActionRecord[]>(
    "/actions"
  );
  if (remote.ok && remote.data) {
    const rows = Array.isArray(remote.data)
      ? remote.data
      : Array.isArray(remote.data.actions)
      ? remote.data.actions
      : [];
    if (rows.length > 0) {
      return rows
        .map((a) => ({
          ...a,
          actorName: normalizeVolunteerName(a.actorName),
          source: "dynamodb" as const,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  }

  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.actions);
    const list = raw ? (JSON.parse(raw) as VolunteerActionRecord[]) : [];
    return list
      .map((a) => ({
        ...a,
        actorName: normalizeVolunteerName(a.actorName),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function logVolunteerAction(input: Omit<VolunteerActionRecord, "id" | "createdAt" | "source">): Promise<VolunteerActionRecord> {
  const entry: VolunteerActionRecord = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    actorName: normalizeVolunteerName(input.actorName),
    actorEmail: input.actorEmail,
    actionType: input.actionType,
    title: normalizeVolunteerName(input.title),
    details: normalizeVolunteerName(input.details),
    location: input.location,
    createdAt: new Date().toISOString(),
  };

  // Best-effort remote DynamoDB write
  const remote = await tryRemoteJson<{ action?: VolunteerActionRecord }>("/actions", {
    method: "POST",
    body: JSON.stringify(entry),
  });
  if (remote.ok) {
    entry.source = "dynamodb";
  } else {
    entry.source = "local-mirror";
  }

  // Always mirror locally for instant cross-tab / cross-dashboard updates
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.actions);
      const list = raw ? (JSON.parse(raw) as VolunteerActionRecord[]) : [];
      const next = [entry, ...list].slice(0, 120);
      window.localStorage.setItem(STORAGE_KEYS.actions, JSON.stringify(next));
      broadcastChange("actions");
    } catch {
      // ignore storage quota errors
    }
  }
  return entry;
}

export function getActionsLastReadTs(): number {
  if (typeof window === "undefined") return 0;
  const raw = window.localStorage.getItem(STORAGE_KEYS.readTs);
  return raw ? Number(raw) || 0 : 0;
}

export function markAllActionsRead(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEYS.readTs, String(Date.now()));
  broadcastChange("actions");
}
