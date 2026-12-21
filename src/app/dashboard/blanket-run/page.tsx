"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Home,
  Loader2,
  Lock,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Zap,
} from "lucide-react";
import { ActiveVolunteerBar } from "@/components/dashboard/ActiveVolunteerBar";
import { VolunteerActivityPanel } from "@/components/dashboard/VolunteerActivityPanel";
import { VolunteerLoginModal } from "@/components/dashboard/VolunteerLoginModal";
import { useToast } from "@/components/ToastProvider";
import type { AwsBundle, AwsPlace } from "@/lib/aws-blanket-run";
import { fetchLiveWeatherOpenMeteo, type LiveWeatherDetails } from "@/lib/client-weather";
import {
  getLoggedInVolunteer,
  getViewedVolunteerName,
  listVolunteers,
  logVolunteerAction,
  normalizeVolunteerName,
  setViewedVolunteerName,
  subscribeVolunteerSync,
  type VolunteerRecord,
} from "@/lib/volunteer-store";

const AWS_API = (
  process.env.NEXT_PUBLIC_AWS_DB ||
  "https://4ggflvskog.execute-api.ap-south-1.amazonaws.com"
).replace(/\/+$/, "");

// Default Relief Center coordinates (Patna / Station Road region)
const DEFAULT_CENTER_LAT = 25.5941;
const DEFAULT_CENTER_LNG = 85.1376;

export default function BlanketRunDashboardPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [collectionPoints, setCollectionPoints] = useState<AwsPlace[]>([]);
  const [shelters, setShelters] = useState<AwsPlace[]>([]);
  const [bundles, setBundles] = useState<AwsBundle[]>([]);

  // Dynamic volunteer list + separate loggedInVolunteer vs viewedVolunteer
  const [volunteers, setVolunteers] = useState<VolunteerRecord[]>([]);
  const [loggedInVolunteer, setLoggedInVolunteerState] = useState<VolunteerRecord | null>(null);
  const [viewedVolunteerName, setViewedVolunteerNameState] = useState<string>("Riya Sharma");
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [blockedActionLabel, setBlockedActionLabel] = useState<string | undefined>(undefined);

  // Live Relief Center weather (Open-Meteo)
  const [weather, setWeather] = useState<LiveWeatherDetails | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [raceResult, setRaceResult] = useState<string | null>(null);

  // Add place form
  const [newPlaceOpen, setNewPlaceOpen] = useState(false);
  const [pName, setPName] = useState("");
  const [pType, setPType] = useState<"collection" | "shelter">("collection");
  const [pArea, setPArea] = useState("");
  const [pBlankets, setPBlankets] = useState("20");
  const [pJackets, setPJackets] = useState("10");

  // Create bundle form
  const [fromPlaceId, setFromPlaceId] = useState("");
  const [toShelterId, setToShelterId] = useState("");
  const [bBlankets, setBBlankets] = useState("5");
  const [bJackets, setBJackets] = useState("2");

  // Inline stock / needs editors
  const [stockDraft, setStockDraft] = useState<Record<string, { b: string; j: string }>>({});
  const [needsDraft, setNeedsDraft] = useState<Record<string, { b: string; j: string }>>({});

  const viewedVolunteer = useMemo(() => {
    return (
      volunteers.find((v) => v.fullName.toLowerCase() === viewedVolunteerName.toLowerCase()) ||
      volunteers[0] ||
      null
    );
  }, [volunteers, viewedVolunteerName]);

  const isReadOnly = useMemo(() => {
    if (!viewedVolunteer) return false;
    if (!loggedInVolunteer) return true;
    return loggedInVolunteer.email.toLowerCase() !== viewedVolunteer.email.toLowerCase();
  }, [loggedInVolunteer, viewedVolunteer]);

  const requireAuth = (actionLabel: string): boolean => {
    if (!isReadOnly && loggedInVolunteer) return true;
    setBlockedActionLabel(actionLabel);
    setLoginModalOpen(true);
    return false;
  };

  const loadVolunteers = useCallback(async () => {
    const res = await listVolunteers();
    setVolunteers(res.volunteers);
    const session = getLoggedInVolunteer();
    setLoggedInVolunteerState(session);
    const savedViewed = getViewedVolunteerName();
    if (savedViewed && res.volunteers.some((v) => v.fullName.toLowerCase() === savedViewed.toLowerCase())) {
      setViewedVolunteerNameState(savedViewed);
    } else if (session) {
      setViewedVolunteerNameState(session.fullName);
    } else if (res.volunteers[0]) {
      setViewedVolunteerNameState(res.volunteers[0].fullName);
    }
  }, []);

  const loadState = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const [placesRes, bundlesRes] = await Promise.all([
        fetch(`${AWS_API}/places`, { cache: "no-store" }),
        fetch(`${AWS_API}/bundles`, { cache: "no-store" }),
      ]);
      if (placesRes.ok) {
        const pData = await placesRes.json();
        if (pData.collectionPoints) {
          setCollectionPoints(pData.collectionPoints);
          setFromPlaceId((prev) => prev || pData.collectionPoints[0]?.id || "");
        }
        if (pData.shelters) {
          setShelters(pData.shelters);
          setToShelterId((prev) => prev || pData.shelters[0]?.id || "");
        }
      }
      if (bundlesRes.ok) {
        const bData = await bundlesRes.json();
        if (Array.isArray(bData)) {
          setBundles(
            bData.map((b: AwsBundle) => ({
              ...b,
              claimedBy: b.claimedBy ? normalizeVolunteerName(b.claimedBy) : b.claimedBy,
            }))
          );
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadWeather = useCallback(async () => {
    setWeatherLoading(true);
    try {
      const w = await fetchLiveWeatherOpenMeteo(
        DEFAULT_CENTER_LAT,
        DEFAULT_CENTER_LNG,
        "Patna Relief Center"
      );
      setWeather(w);
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVolunteers();
    void loadState(false);
    void loadWeather();
    const t = window.setInterval(() => {
      void loadState(true);
      void loadVolunteers();
    }, 5000);
    const unsub = subscribeVolunteerSync((type) => {
      if (type === "volunteers" || type === "session" || type === "viewed" || type === "all") {
        void loadVolunteers();
      }
    });
    return () => {
      window.clearInterval(t);
      unsub();
    };
  }, [loadState, loadVolunteers, loadWeather]);

  const handleSelectVolunteer = (vol: VolunteerRecord) => {
    setViewedVolunteerNameState(vol.fullName);
    setViewedVolunteerName(vol.fullName);
  };

  const handleAddPlace = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth("+ Add Point / Shelter")) return;
    if (!pName.trim()) return;
    setBusyId("add-place");
    try {
      const res = await fetch(`${AWS_API}/places`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: pName.trim(),
          type: pType,
          area: pArea.trim(),
          blankets: Number(pBlankets) || 0,
          jackets: Number(pJackets) || 0,
        }),
      });
      if (res.ok) {
        await logVolunteerAction({
          actorName: loggedInVolunteer!.fullName,
          actorEmail: loggedInVolunteer!.email,
          actionType: "place_added",
          title: `Added ${pType === "collection" ? "Collection Point" : "Shelter"}`,
          details: `${pName.trim()} (${pBlankets}B / ${pJackets}J)`,
          location: pArea.trim() || "Regional Hub",
        });
        showToast({
          variant: "success",
          title: `${pType === "collection" ? "Collection Point" : "Shelter"} saved to DynamoDB`,
        });
        setPName("");
        setPArea("");
        setNewPlaceOpen(false);
        await loadState(false);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAddStock = async (point: AwsPlace) => {
    if (!requireAuth(`+ Add Donation at ${point.name}`)) return;
    const draft = stockDraft[point.id] || { b: "5", j: "2" };
    const b = Math.max(0, parseInt(draft.b, 10) || 0);
    const j = Math.max(0, parseInt(draft.j, 10) || 0);
    if (!b && !j) return;
    setBusyId(`stock-${point.id}`);
    try {
      const res = await fetch(`${AWS_API}/places/${point.id}/stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blankets: b, jackets: j }),
      });
      if (res.ok) {
        await logVolunteerAction({
          actorName: loggedInVolunteer!.fullName,
          actorEmail: loggedInVolunteer!.email,
          actionType: "donation_added",
          title: `Added +${b}B / +${j}J stock`,
          details: `Live donation recorded at ${point.name}.`,
          location: point.area || point.name,
        });
        showToast({
          variant: "success",
          title: `Added +${b} blankets, +${j} jackets at ${point.name}`,
        });
        await loadState(false);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateNeeds = async (shelter: AwsPlace) => {
    if (!requireAuth(`Update Needs Mid-Route for ${shelter.name}`)) return;
    const draft = needsDraft[shelter.id] || {
      b: String(Math.max(0, shelter.blankets - 5)),
      j: String(Math.max(0, shelter.jackets - 2)),
    };
    const b = Math.max(0, parseInt(draft.b, 10) || 0);
    const j = Math.max(0, parseInt(draft.j, 10) || 0);
    setBusyId(`needs-${shelter.id}`);
    try {
      const res = await fetch(`${AWS_API}/places/${shelter.id}/needs`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blankets: b, jackets: j }),
      });
      const json = await res.json();
      if (res.ok) {
        await logVolunteerAction({
          actorName: loggedInVolunteer!.fullName,
          actorEmail: loggedInVolunteer!.email,
          actionType: "needs_updated",
          title: `Updated shelter needs (v${json.needsVersion})`,
          details: `${shelter.name} now needs ${b} blankets, ${j} jackets.`,
          location: shelter.area || shelter.name,
        });
        showToast({
          variant: "info",
          title: `Shelter needs updated (v${json.needsVersion})`,
          description: `${shelter.name} now needs ${b} blankets, ${j} jackets. Active volunteers alerted.`,
        });
        await loadState(false);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateBundle = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth("Create Delivery Bundle")) return;
    if (!fromPlaceId || !toShelterId) return;
    setBusyId("create-bundle");
    try {
      const res = await fetch(`${AWS_API}/bundles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromPlaceId,
          toShelterId,
          blankets: Math.max(0, parseInt(bBlankets, 10) || 0),
          jackets: Math.max(0, parseInt(bJackets, 10) || 0),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        await logVolunteerAction({
          actorName: loggedInVolunteer!.fullName,
          actorEmail: loggedInVolunteer!.email,
          actionType: "bundle_created",
          title: `Created bundle (${json.blankets}B / ${json.jackets}J)`,
          details: `Reserved atomically from ${json.fromName} to ${json.toName}.`,
          location: json.toName,
        });
        showToast({
          variant: "success",
          title: "Bundle created atomically (TransactWriteItems)",
          description: `${json.blankets} blankets & ${json.jackets} jackets reserved for ${json.toName}.`,
        });
        await loadState(false);
      } else {
        showToast({
          variant: "error",
          title: res.status === 409 ? "Insufficient Stock (Atomic Guard)" : "Create bundle failed",
          description: json.error || "Not enough stock available at this collection point.",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBundleAction = async (
    bundleId: string,
    action: "claim" | "release" | "deliver",
    volunteer = viewedVolunteerName
  ) => {
    if (!requireAuth(`${action.toUpperCase()} bundle`)) return;
    const actor = loggedInVolunteer!.fullName;
    setBusyId(`${action}-${bundleId}`);
    try {
      const res = await fetch(`${AWS_API}/bundles/${bundleId}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volunteer: action === "claim" ? actor : volunteer }),
      });
      const json = await res.json();
      if (res.ok) {
        const actionType =
          action === "claim"
            ? "bundle_claimed"
            : action === "release"
            ? "bundle_released"
            : "bundle_delivered";
        await logVolunteerAction({
          actorName: actor,
          actorEmail: loggedInVolunteer!.email,
          actionType,
          title: `Bundle ${action === "claim" ? "claimed" : action === "release" ? "released" : "delivered"}`,
          details: `Bundle ${bundleId.slice(0, 8)} updated in Amazon DynamoDB.`,
        });
        if (action === "deliver" && json.extra && (json.extra.blankets > 0 || json.extra.jackets > 0)) {
          showToast({
            variant: "info",
            title: "Delivered — Extra Items Leftover!",
            description: `Shelter reduced needs mid-route. Extra returned: ${json.extra.blankets} blankets, ${json.extra.jackets} jackets.`,
          });
        } else {
          showToast({
            variant: "success",
            title: `Bundle ${action === "claim" ? "claimed" : action === "release" ? "released" : "delivered"}`,
            description: `By ${actor} in DynamoDB.`,
          });
        }
        await loadState(false);
      } else {
        showToast({
          variant: "error",
          title: res.status === 409 ? "Atomic Conflict (409)" : "Action failed",
          description: json.claimedBy
            ? `Already claimed by ${normalizeVolunteerName(json.claimedBy)}!`
            : json.error || "Action blocked by DynamoDB condition.",
        });
        await loadState(false);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRaceTest = async (bundleId: string) => {
    if (!requireAuth("⚡ Race Test")) return;
    const v1 = volunteers[0]?.fullName || "Riya Sharma";
    const v2 = volunteers[1]?.fullName || "Aman Sharma";
    setBusyId(`race-${bundleId}`);
    setRaceResult(null);
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${AWS_API}/bundles/${bundleId}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ volunteer: v1 }),
        }).then(async (r) => ({ who: v1, status: r.status, body: await r.json() })),
        fetch(`${AWS_API}/bundles/${bundleId}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ volunteer: v2 }),
        }).then(async (r) => ({ who: v2, status: r.status, body: await r.json() })),
      ]);

      const winner = [r1, r2].find((r) => r.status === 200);
      const loser = [r1, r2].find((r) => r.status === 409);
      const msg =
        winner && loser
          ? `Race Test Passed! ${winner.who} won (HTTP 200). ${loser.who} was atomically blocked by DynamoDB (HTTP 409 — already claimed by ${normalizeVolunteerName(loser.body.claimedBy || winner.who)}).`
          : `${r1.who}: HTTP ${r1.status} | ${r2.who}: HTTP ${r2.status}`;
      setRaceResult(msg);
      await logVolunteerAction({
        actorName: loggedInVolunteer!.fullName,
        actorEmail: loggedInVolunteer!.email,
        actionType: "race_test",
        title: "Ran atomic claim race test",
        details: msg,
      });
      showToast({ variant: "success", title: "Concurrent Claim Race Resolved", description: msg });
      await loadState(false);
    } finally {
      setBusyId(null);
    }
  };

  const totalBlankets = collectionPoints.reduce((s, p) => s + p.blankets, 0);
  const totalJackets = collectionPoints.reduce((s, p) => s + p.jackets, 0);
  const openCount = bundles.filter((b) => b.status === "open").length;
  const claimedCount = bundles.filter((b) => b.status === "claimed").length;

  return (
    <div className="min-h-screen bg-[#050b18] text-slate-100">
      {/* Top Pinned Navbar */}
      <header className="fixed top-0 inset-x-0 z-50 border-b border-sky-400/25 bg-[#07162a] px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white p-1">
              <img src="/images/ags-logo.png" alt="AWS Blanket Run" className="h-full w-full object-contain" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold text-white">AWS Blanket Run</p>
              <p className="text-[10px] font-mono text-sky-300">Amplify • Lambda • DynamoDB</p>
            </div>
          </div>

          {/* Dynamic Volunteer Switcher */}
          <ActiveVolunteerBar
            volunteers={volunteers}
            loggedInVolunteer={loggedInVolunteer}
            viewedVolunteerName={viewedVolunteerName}
            onSelectVolunteer={handleSelectVolunteer}
            compact
          />

          <div className="flex items-center gap-2">
            <VolunteerActivityPanel currentActorName={loggedInVolunteer?.fullName} />
            <button
              type="button"
              onClick={() => {
                if (!requireAuth("+ Add Point / Shelter")) return;
                setNewPlaceOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#007CC3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#008be0]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Point / Shelter
            </button>
            <button
              type="button"
              onClick={() => {
                void loadState(false);
                void loadVolunteers();
                void loadWeather();
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-sky-400/35 bg-[#0b1f3a] px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Sync
            </button>
            <a
              href="/dashboard/hub/"
              className="rounded-xl border border-sky-400/35 bg-[#0b1f3a] px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:text-white"
            >
              Hub Ops
            </a>
            <a
              href="/"
              className="rounded-xl border border-slate-700 bg-[#081529] px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              Sign In Page
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pt-24 pb-16 sm:px-6 space-y-5">
        {/* Read-Only Banner when viewing another volunteer's dashboard */}
        {isReadOnly && viewedVolunteer && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-[#261a06] px-4 py-3 text-xs text-amber-100">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Viewing <strong>{viewedVolunteer.fullName}&apos;s</strong> dashboard{" "}
                <strong className="text-amber-300">(Read-Only)</strong>. Sign in as{" "}
                <strong>{viewedVolunteer.fullName}</strong> to make changes.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setBlockedActionLabel(undefined);
                setLoginModalOpen(true);
              }}
              className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#050b18] hover:bg-amber-400"
            >
              Sign in as {viewedVolunteer.fullName.split(" ")[0]}
            </button>
          </div>
        )}

        {/* Hero KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Collection Stock</p>
            <p className="mt-1 text-2xl font-extrabold text-sky-300">
              {totalBlankets} <span className="text-xs font-semibold text-slate-300">blankets</span>
            </p>
            <p className="text-xs text-cyan-300">{totalJackets} jackets ready</p>
          </div>
          <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Open Pickups</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-400">{openCount}</p>
            <p className="text-xs text-slate-400">Atomic claim guarded</p>
          </div>
          <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Claimed In Route</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-300">{claimedCount}</p>
            <p className="text-xs text-slate-400">Mid-route version checked</p>
          </div>
          <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Thermometer className="h-3.5 w-3.5 text-sky-400" />
              Relief Center Temp
            </p>
            {weatherLoading || !weather ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-sky-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Fetching temp...
              </p>
            ) : (
              <>
                <p className="mt-1 text-2xl font-extrabold text-white">{weather.temperatureC}°C</p>
                <p className="text-[11px] text-slate-300 truncate">
                  {weather.condition} • {weather.windKmh} km/h
                </p>
              </>
            )}
          </div>
          <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Active Database</p>
            <p className="mt-1 text-lg font-extrabold text-white flex items-center gap-1.5">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              DynamoDB Live
            </p>
            <p className="text-[11px] font-mono text-slate-400">TransactWriteItems ON</p>
          </div>
        </div>

        {raceResult && (
          <div className="rounded-2xl border border-emerald-400/50 bg-[#06232a] px-4 py-3 text-xs font-semibold text-emerald-200 flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{raceResult}</span>
          </div>
        )}

        {/* Add Collection Point / Shelter Drawer */}
        {newPlaceOpen && (
          <form onSubmit={handleAddPlace} className="rounded-2xl border border-sky-400/45 bg-[#07162a] p-4 grid gap-2.5 sm:grid-cols-6 items-end">
            <div className="sm:col-span-2">
              <label className="text-[10px] uppercase text-slate-300 font-semibold">Name</label>
              <input value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Sector 21 Point / Hope Shelter" className="auth-input mt-1 w-full rounded-xl px-3 py-2 text-xs" required />
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-300 font-semibold">Type</label>
              <select value={pType} onChange={(e) => setPType(e.target.value as "collection" | "shelter")} className="auth-input mt-1 w-full rounded-xl px-2.5 py-2 text-xs bg-[#061224]">
                <option value="collection" className="bg-[#07182e]">Collection Point</option>
                <option value="shelter" className="bg-[#07182e]">Shelter</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase text-slate-300 font-semibold">Area</label>
              <input value={pArea} onChange={(e) => setPArea(e.target.value)} placeholder="Patna / Jehanabad" className="auth-input mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="text" inputMode="numeric" value={pBlankets} onChange={(e) => setPBlankets(e.target.value.replace(/[^0-9]/g, ""))} title="Blankets" placeholder="B" className="auth-input rounded-xl px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" />
              <input type="text" inputMode="numeric" value={pJackets} onChange={(e) => setPJackets(e.target.value.replace(/[^0-9]/g, ""))} title="Jackets" placeholder="J" className="auth-input rounded-xl px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" />
            </div>
            <button disabled={busyId === "add-place"} type="submit" className="rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500">
              Save Place
            </button>
          </form>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-sky-300">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading AWS DynamoDB state...
          </div>
        ) : (
          <>
            {/* Collection Points & Nearby Shelters */}
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-sky-400" />
                  Collection Points (Live Stock)
                </h2>
                <div className="space-y-2.5">
                  {collectionPoints.map((pt) => {
                    const draft = stockDraft[pt.id] || { b: "5", j: "2" };
                    return (
                      <div key={pt.id} className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-white">{pt.name}</p>
                            <p className="text-[11px] text-slate-300">{pt.area || "Regional Hub"}</p>
                          </div>
                          <div className="flex items-center gap-2 font-mono text-xs">
                            <span className="rounded bg-[#07162a] border border-sky-400/35 px-2 py-0.5 text-sky-300">{pt.blankets} Blankets</span>
                            <span className="rounded bg-[#07162a] border border-cyan-400/35 px-2 py-0.5 text-cyan-300">{pt.jackets} Jackets</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input type="text" inputMode="numeric" value={draft.b} onChange={(e) => setStockDraft((p) => ({ ...p, [pt.id]: { ...draft, b: e.target.value.replace(/[^0-9]/g, "") } }))} className="auth-input w-20 rounded-lg px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" title="Blankets to add" placeholder="0" />
                          <input type="text" inputMode="numeric" value={draft.j} onChange={(e) => setStockDraft((p) => ({ ...p, [pt.id]: { ...draft, j: e.target.value.replace(/[^0-9]/g, "") } }))} className="auth-input w-20 rounded-lg px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" title="Jackets to add" placeholder="0" />
                          <button disabled={busyId === `stock-${pt.id}`} onClick={() => void handleAddStock(pt)} type="button" className="rounded-lg bg-[#007CC3] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#008be0]">
                            + Add Donation
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Home className="h-4 w-4 text-emerald-400" />
                  Nearby Shelters (Mid-Route Versioned Needs)
                </h2>
                <div className="space-y-2.5">
                  {shelters.map((sh) => {
                    const draft = needsDraft[sh.id] || {
                      b: String(Math.max(0, sh.blankets - 5)),
                      j: String(Math.max(0, sh.jackets - 2)),
                    };
                    return (
                      <div key={sh.id} className="rounded-xl border border-sky-400/25 bg-[#0b1f3a] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-white">
                              {sh.name}{" "}
                              <span className="ml-1 rounded bg-[#06232a] border border-emerald-500/40 px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-300">
                                v{sh.needsVersion ?? 1}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-300">{sh.area || "Partner Shelter"}</p>
                          </div>
                          <div className="flex items-center gap-2 font-mono text-xs">
                            <span className="rounded bg-[#261a06] border border-amber-400/40 px-2 py-0.5 text-amber-300">Needs {sh.blankets}B</span>
                            <span className="rounded bg-[#261a06] border border-amber-400/40 px-2 py-0.5 text-amber-200">{sh.jackets}J</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input type="text" inputMode="numeric" value={draft.b} onChange={(e) => setNeedsDraft((p) => ({ ...p, [sh.id]: { ...draft, b: e.target.value.replace(/[^0-9]/g, "") } }))} className="auth-input w-20 rounded-lg px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" title="New blankets need" placeholder="0" />
                          <input type="text" inputMode="numeric" value={draft.j} onChange={(e) => setNeedsDraft((p) => ({ ...p, [sh.id]: { ...draft, j: e.target.value.replace(/[^0-9]/g, "") } }))} className="auth-input w-20 rounded-lg px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" title="New jackets need" placeholder="0" />
                          <button disabled={busyId === `needs-${sh.id}`} onClick={() => void handleUpdateNeeds(sh)} type="button" className="rounded-lg border border-amber-500/50 bg-[#261a06] px-3 py-2 text-[11px] font-semibold text-amber-200 hover:bg-[#3a280a]">
                            Update Needs Mid-Route
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Atomic Bundle Creator */}
            <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-sky-400" />
                  Create Delivery Bundle (Atomic Stock Deduction)
                </h2>
                <span className="font-mono text-[10px] text-emerald-300">DynamoDB TransactWriteItems</span>
              </div>
              <form onSubmit={handleCreateBundle} className="grid gap-2.5 sm:grid-cols-5 items-end">
                <div>
                  <label className="text-[10px] uppercase text-slate-300 font-semibold">From Collection Point</label>
                  <select value={fromPlaceId} onChange={(e) => setFromPlaceId(e.target.value)} className="auth-input mt-1 w-full rounded-xl px-2.5 py-2 text-xs bg-[#061224]">
                    {collectionPoints.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#07182e]">
                        {p.name} ({p.blankets}B / {p.jackets}J)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-300 font-semibold">To Shelter</label>
                  <select value={toShelterId} onChange={(e) => setToShelterId(e.target.value)} className="auth-input mt-1 w-full rounded-xl px-2.5 py-2 text-xs bg-[#061224]">
                    {shelters.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#07182e]">
                        {s.name} (needs {s.blankets}B / {s.jackets}J)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-300 font-semibold">Blankets</label>
                  <input type="text" inputMode="numeric" value={bBlankets} onChange={(e) => setBBlankets(e.target.value.replace(/[^0-9]/g, ""))} placeholder="0" className="auth-input mt-1 w-full rounded-xl px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-300 font-semibold">Jackets</label>
                  <input type="text" inputMode="numeric" value={bJackets} onChange={(e) => setBJackets(e.target.value.replace(/[^0-9]/g, ""))} placeholder="0" className="auth-input mt-1 w-full rounded-xl px-3 py-2 text-sm leading-normal font-mono text-white caret-sky-400 placeholder:text-slate-400" />
                </div>
                <button disabled={busyId === "create-bundle"} type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007CC3] py-2 text-xs font-bold text-white hover:bg-[#008be0]">
                  Create Bundle <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            </section>

            {/* Bundles Board (Claim / Race Test / Release / Deliver) */}
            <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Package className="h-4 w-4 text-sky-400" />
                Volunteer Pickups &amp; Claimed Bundles ({bundles.length})
              </h2>
              {bundles.length === 0 ? (
                <p className="text-xs text-slate-400">No bundles created yet. Use the form above to reserve blankets &amp; jackets atomically.</p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {bundles.map((b) => (
                    <div key={b.id} className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-white">{b.fromName} → {b.toName}</p>
                          <p className="font-mono text-[11px] text-sky-300 mt-0.5">{b.blankets} Blankets • {b.jackets} Jackets</p>
                        </div>
                        <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          b.status === "delivered"
                            ? "border-emerald-500/45 bg-[#06232a] text-emerald-300"
                            : b.status === "claimed"
                            ? "border-amber-500/45 bg-[#261a06] text-amber-300"
                            : "border-sky-400/45 bg-[#07162a] text-sky-300"
                        }`}>
                          {b.status}
                        </span>
                      </div>

                      {b.claimedBy && (
                        <p className="text-[11px] text-slate-300">
                          Claimed by: <strong className="text-white">{b.claimedBy}</strong>
                        </p>
                      )}

                      {b.status === "claimed" && b.needsChanged && (
                        <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/50 bg-[#261a06] px-2.5 py-1.5 text-[11px] text-amber-200">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                          <span>
                            <strong>Needs changed mid-route!</strong> Shelter now needs {b.shelterNeedsNow?.blankets}B / {b.shelterNeedsNow?.jackets}J.
                          </span>
                        </div>
                      )}

                      {b.status === "delivered" && b.extra && (b.extra.blankets > 0 || b.extra.jackets > 0) && (
                        <p className="rounded-lg border border-cyan-500/40 bg-[#06232a] px-2.5 py-1 text-[11px] text-cyan-200">
                          Extra returned: {b.extra.blankets}B / {b.extra.jackets}J (available to redirect)
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {b.status === "open" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === `claim-${b.id}`}
                              onClick={() => void handleBundleAction(b.id, "claim")}
                              className="flex-1 rounded-lg bg-[#007CC3] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#008be0]"
                            >
                              Claim as {viewedVolunteerName.split(" ")[0]}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `race-${b.id}`}
                              onClick={() => void handleRaceTest(b.id)}
                              className="rounded-lg border border-violet-400/50 bg-violet-950/70 px-2.5 py-1.5 text-[11px] font-bold text-violet-200 hover:bg-violet-900"
                            >
                              ⚡ Race Test
                            </button>
                          </>
                        )}
                        {b.status === "claimed" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === `deliver-${b.id}`}
                              onClick={() => void handleBundleAction(b.id, "deliver", b.claimedBy || viewedVolunteerName)}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Deliver
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `release-${b.id}`}
                              onClick={() => void handleBundleAction(b.id, "release", b.claimedBy || viewedVolunteerName)}
                              className="rounded-lg border border-slate-600 bg-[#07162a] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-[#102b4f]"
                            >
                              Release
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <VolunteerLoginModal
        open={loginModalOpen}
        targetVolunteer={viewedVolunteer}
        actionLabel={blockedActionLabel}
        onClose={() => setLoginModalOpen(false)}
        onAuthenticated={(vol) => {
          setLoggedInVolunteerState(vol);
          setViewedVolunteerNameState(vol.fullName);
          void loadVolunteers();
        }}
      />
    </div>
  );
}
