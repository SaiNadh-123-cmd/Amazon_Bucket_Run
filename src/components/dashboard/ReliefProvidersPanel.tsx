"use client";

import { useState, type FormEvent } from "react";
import { Crosshair, ExternalLink, Loader2, Search, ShieldCheck } from "lucide-react";
interface ReliefProviderCard {
  id: string;
  name: string;
  category: string;
  region: string;
  summary: string;
  applyUrl: string;
  yearlyActions: { year: number; action: string; units: string }[];
  upcomingPlan: string;
  source: "reliefweb" | "overpass" | "curated";
}

export function ReliefProvidersPanel({
  gpsLat,
  gpsLng,
}: {
  gpsLat?: number;
  gpsLng?: number;
}) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState<ReliefProviderCard[]>([]);
  const [searched, setSearched] = useState(false);

  const runSearch = async (params: { q?: string; lat?: number; lng?: number }) => {
    setLoading(true);
    setSearched(true);
    try {
      const qs = new URLSearchParams();
      if (params.q) qs.set("q", params.q);
      if (params.lat !== undefined && params.lng !== undefined) {
        qs.set("lat", String(params.lat));
        qs.set("lng", String(params.lng));
      }
      const res = await fetch(`/api/relief-providers?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      setProviders(json.providers ?? []);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch({ q: query.trim() });
  };

  const handleUseLiveLocation = () => {
    if (gpsLat !== undefined && gpsLng !== undefined) {
      void runSearch({ lat: gpsLat, lng: gpsLng });
      return;
    }
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void runSearch({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => void runSearch({ q: "winter shelter" })
      );
    } else {
      void runSearch({ q: "winter shelter" });
    }
  };

  return (
    <section className="rounded-2xl border border-sky-400/35 bg-[#07162a] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            Check for Relief Providers (ReliefWeb + Local Aid)
          </h2>
          <p className="text-[11px] text-slate-300">
            Search verified agencies by name/keyword or use live GPS to view 4–5 year relief actions and apply directly.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseLiveLocation}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-[#0b1f3a] px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-[#007CC3] hover:text-white disabled:opacity-50"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Use Live Location
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search specific provider (e.g., Red Cross, winter blanket, Salvation Army)..."
            className="auth-input w-full rounded-xl pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#007CC3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008be0] disabled:opacity-60"
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Search Providers
        </button>
      </form>

      {!searched && (
        <p className="text-xs text-slate-400">
          Click <strong className="text-sky-300">Use Live Location</strong> or search for a relief provider to inspect historical actions and aid links.
        </p>
      )}

      {providers.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {providers.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-sky-400/30 bg-[#0b1f3a] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">{p.name}</p>
                    <p className="text-[11px] text-sky-300">
                      {p.category} • {p.region}
                    </p>
                  </div>
                  <span className="rounded bg-[#07162a] border border-sky-400/30 px-2 py-0.5 font-mono text-[9.5px] uppercase text-sky-300">
                    {p.source}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{p.summary}</p>
                <div className="space-y-1 border-t border-sky-400/20 pt-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Year-by-Year Relief Actions
                  </p>
                  {p.yearlyActions.map((ya) => (
                    <div
                      key={`${p.id}-${ya.year}`}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-slate-200 truncate">
                        <strong className="font-mono text-sky-300">{ya.year}:</strong> {ya.action}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-emerald-300">
                        {ya.units}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="rounded-lg bg-[#07162a] px-2.5 py-1.5 text-[11px] text-amber-200">
                  <strong>Upcoming Plan:</strong> {p.upcomingPlan}
                </p>
              </div>
              <a
                href={p.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-bold text-white hover:bg-[#008be0]"
              >
                Apply for Aid
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
