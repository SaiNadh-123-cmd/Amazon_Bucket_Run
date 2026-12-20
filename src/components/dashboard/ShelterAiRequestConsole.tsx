"use client";

import { useState, type FormEvent } from "react";
import { Bot, Crosshair, Loader2, Send } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

interface Message {
  id: string;
  sender: "user" | "assistant";
  text: string;
}

interface ShelterAiRequestConsoleProps {
  gpsLat?: number;
  gpsLng?: number;
  locationLabel?: string;
  gpsLoading?: boolean;
  onEnableGps: () => void;
  onOrderCreated: () => Promise<void>;
}

export function ShelterAiRequestConsole({
  gpsLat,
  gpsLng,
  locationLabel,
  gpsLoading = false,
  onEnableGps,
  onOrderCreated,
}: ShelterAiRequestConsoleProps) {
  const { showToast } = useToast();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "intro",
      sender: "assistant",
      text: "Tell me what winter relief bundles you need (e.g., \"We need 6 blanket bundles\"). I'll verify your quantity and GPS location, then send it directly to the Volunteer Hub for approval.",
    },
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: "user", text }]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ai/shelter-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          lat: gpsLat,
          lng: gpsLng,
          locationLabel,
        }),
      });
      const data = await res.json();

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: data.reply || data.error || "Unable to process request.",
        },
      ]);

      if (data.submitted) {
        showToast({
          variant: "success",
          title: "Relief Request Sent",
          description: "Waiting for Volunteer Hub approval.",
        });
        await onOrderCreated();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-sky-400/35 bg-[#07162a] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/25 bg-[#0b1f3a] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Bot className="h-4 w-4 text-sky-400" />
          <span>AI Relief Request Console</span>
        </div>
        <button
          type="button"
          disabled={gpsLoading}
          onClick={onEnableGps}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition disabled:opacity-60 ${
            gpsLat && gpsLng
              ? "border-emerald-500/45 bg-[#06232a] text-emerald-300"
              : "border-amber-500/45 bg-[#261a06] text-amber-200 hover:bg-[#38270a]"
          }`}
        >
          {gpsLoading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Crosshair className="h-3 w-3" />
          )}
          {gpsLoading
            ? "Locating..."
            : gpsLat && gpsLng
            ? `GPS Ready (${gpsLat.toFixed(2)}, ${gpsLng.toFixed(2)})`
            : "Enable GPS Location"}
        </button>
      </div>

      <div className="max-h-48 overflow-y-auto space-y-2 p-3 bg-[#061224]">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                m.sender === "user"
                  ? "bg-[#007CC3] text-white"
                  : "border border-sky-400/30 bg-[#0b1f3a] text-slate-100"
              }`}
            >
              {m.text.replace(/\*\*/g, "")}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
            <Loader2 className="h-3 w-3 animate-spin" />
            Submitting request...
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-sky-400/20 bg-[#081529] p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='e.g. "We need 5 blanket bundles immediately"'
          className="auth-input flex-1 rounded-xl px-3 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1 rounded-xl bg-[#007CC3] px-3 py-2 text-xs font-semibold text-white hover:bg-[#008be0] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
