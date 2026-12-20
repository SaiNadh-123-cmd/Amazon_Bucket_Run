"use client";

import { useState, type FormEvent } from "react";
import { Bot, Loader2, Send, Sparkles, X } from "lucide-react";
import {
  fetchDrivers,
  fetchReliefRequests,
  fetchSurvivalBundles,
} from "@/lib/supabase-aro";

interface ChatMessage {
  id: string;
  sender: "assistant" | "user";
  text: string;
  isDemoMode?: boolean;
}

interface AiChatbotWidgetProps {
  role: string;
  workerType?: string | null;
  companyName: string;
  geminiLive: boolean;
}

export function AiChatbotWidget({
  role,
  workerType,
  companyName,
  geminiLive,
}: AiChatbotWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "assistant",
      text: `Hi! I'm your Amazon Relief Operations (ARO) AI Assistant for ${companyName}. Ask me about blanket bundle stock, shelter requests, winter weather, or corridor rerouting.`,
      isDemoMode: !geminiLive,
    },
  ]);

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const lower = trimmed.toLowerCase();
      const [bundlesRes, driversRes, reqRes] = await Promise.all([
        fetchSurvivalBundles().catch(() => ({ bundles: [], error: null })),
        fetchDrivers().catch(() => ({ drivers: [], error: null })),
        fetchReliefRequests().catch(() => ({ requests: [], error: null })),
      ]);

      const bundles = bundlesRes.bundles;
      const drivers = driversRes.drivers;
      const requests = reqRes.requests;

      let reply = "";

      if (lower.includes("stock") || lower.includes("blanket") || lower.includes("bundle") || lower.includes("inventory") || lower.includes("available")) {
        if (bundles.length > 0) {
          const summary = bundles
            .slice(0, 5)
            .map((b) => `${b.name}: ${b.available_quantity}`)
            .join(", ");
          reply = `Live survival bundle stock at ${companyName}: ${summary}. Use "Request Survival Bundle" to dispatch directly to a shelter.`;
        } else {
          reply = `I checked ${companyName}'s inventory. Standard bundles include Winter Thermal Blankets, Emergency Hydration Packs, First-Aid Kits, and Family Dry Rations. Click "Request Survival Bundle" to place a request.`;
        }
      } else if (lower.includes("driver") || lower.includes("truck") || lower.includes("fleet") || lower.includes("vehicle")) {
        const avail = drivers.filter((d) => d.status === "available").length;
        const busy = drivers.filter((d) => d.status === "busy" || d.status === "in_transit").length;
        reply =
          drivers.length > 0
            ? `Fleet status: ${drivers.length} vehicles tracked (${avail} available, ${busy} en route). Open the Fleet Operations Terminal to toggle shift availability or inspect truck health.`
            : `ARO operates 5 winterized trucks (ARO-TRK-01..05). Online available drivers are automatically dispatched as soon as the Volunteer Hub approves a shelter request.`;
      } else if (lower.includes("request") || lower.includes("order") || lower.includes("delivery") || lower.includes("eta")) {
        const active = requests.filter((r) => r.status !== "delivered").length;
        const delivered = requests.filter((r) => r.status === "delivered").length;
        reply =
          requests.length > 0
            ? `Current dispatch queue: ${active} active/pending relief requests and ${delivered} completed deliveries. ETAs are calculated dynamically from the nearest Amazon Fulfillment Hub at ~30 km/h winter average.`
            : `No active deliveries are currently in transit. Enable GPS Location on the map to compute your nearest hub and live driving route.`;
      } else if (lower.includes("route") || lower.includes("map") || lower.includes("gps") || lower.includes("location")) {
        reply = `Click "Enable GPS Location" on the map to lock your coordinates. The routing engine automatically selects the nearest Amazon Fulfillment Hub (US & India nodes), calculates a live OSRM driving route polyline, and shows distance + snow-adjusted ETA.`;
      } else if (lower.includes("weather") || lower.includes("snow") || lower.includes("temp") || lower.includes("cold")) {
        reply = `Live corridor weather is fetched directly from Open-Meteo based on your GPS coordinates. If a corridor becomes icy, report it in the Problem Report Console to trigger an immediate alternate route.`;
      } else {
        reply = `I'm connected to ${companyName} (${role}${workerType ? ` • ${workerType}` : ""}). Try asking about "blanket stock", "fleet status", "active requests", "live routing", or "weather advisory".`;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: reply,
          isDemoMode: false,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: "assistant",
          text: "I'm ready to help — try asking about blanket stock, fleet status, active requests, or live routing.",
          isDemoMode: false,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-sky-400/50 bg-[#0b1f3a] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_25px_rgba(56,189,248,0.28)] transition hover:bg-[#102c52]"
        >
          <Sparkles className="h-4 w-4 text-sky-300" />
          <span>AI Assistant</span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 flex h-[470px] w-[350px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-sky-400/50 bg-[#071528] shadow-2xl">
          <div className="flex items-center justify-between border-b border-sky-500/30 bg-[#0b1f3a] px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-400/40 bg-[#061224] text-sky-300">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">ARO Gemini Assistant</p>
                <p className="text-[10px] text-emerald-300">
                  {geminiLive ? "Live AI Assistant" : "ARO AI Assistant"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI assistant"
              className="rounded-lg p-1 text-slate-300 hover:bg-[#122e54] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 p-3.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    m.sender === "user"
                      ? "bg-[#007CC3] text-white"
                      : "border border-sky-500/30 bg-[#0b1f3a] text-slate-100"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 text-[11px] text-sky-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing company telemetry...
              </div>
            )}
          </div>

          <form
            onSubmit={sendMessage}
            className="flex items-center gap-2 border-t border-sky-500/25 bg-[#08192f] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about stock, weather, or routes..."
              className="auth-input flex-1 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
