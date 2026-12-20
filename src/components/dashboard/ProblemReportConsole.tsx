"use client";

import { useState, type FormEvent } from "react";
import {
  AlertOctagon,
  BellRing,
  Bot,
  CheckCircle2,
  Loader2,
  Route,
  Send,
  Wrench,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type {
  ProblemActionLog,
  ProblemReportResponse,
  ReroutePlan,
  SessionUser,
} from "@/types/domain";

interface ThreadItem {
  id: string;
  sender: "user" | "assistant";
  text: string;
  actions?: ProblemActionLog[];
  isDemoMode?: boolean;
}

interface ProblemReportConsoleProps {
  user: SessionUser;
  geminiLive: boolean;
  onRerouteApplied?: (plan: ReroutePlan) => void;
  onStateMutated?: () => void;
}

const QUICK_PROMPTS = [
  "I-90 is blocked by heavy snow and black ice — need an alternate route.",
  "Truck heater and snow chains need urgent repair on my active vehicle.",
  "Pickup at the depot is delayed by 30 minutes due to loading dock congestion.",
];

export function ProblemReportConsole({
  user,
  geminiLive,
  onRerouteApplied,
  onStateMutated,
}: ProblemReportConsoleProps) {
  const { showToast } = useToast();
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [thread, setThread] = useState<ThreadItem[]>([
    {
      id: "intro",
      sender: "assistant",
      text: `Problem Report Console active for ${user.companyName} (${user.role}${
        user.workerType ? ` • ${user.workerType}` : ""
      }). Describe any blocked road, weather hazard, truck repair, or delivery issue—I will automatically reroute, create maintenance tickets, and notify affected teams.`,
      isDemoMode: !geminiLive,
    },
  ]);

  const submitReport = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || submitting) return;

    const userItem: ThreadItem = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };

    const nextHistory = [...thread, userItem].map((m) => ({
      sender: m.sender,
      text: m.text,
    }));

    setThread((prev) => [...prev, userItem]);
    setInput("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/ai/report-problem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory,
        }),
      });
      const data: ProblemReportResponse & { error?: string } = await res.json();

      if (!res.ok) {
        setThread((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            sender: "assistant",
            text: data.error || "Failed to process problem report.",
          },
        ]);
        return;
      }

      setThread((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: data.reply,
          actions: data.actions,
          isDemoMode: data.isDemoMode,
        },
      ]);

      if (data.reroutePlan) {
        onRerouteApplied?.(data.reroutePlan);
      }
      if (data.actions && data.actions.length > 0) {
        onStateMutated?.();
        showToast({
          variant: "success",
          title: "Operations Action Executed",
          description: data.actions.map((a) => a.label).join(" • "),
        });
      }
    } catch {
      setThread((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: "assistant",
          text: "Network error while contacting Problem Report Console.",
        },
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitReport(input);
  };

  return (
    <section className="rounded-2xl border border-sky-400/40 bg-[#07162a] overflow-hidden">
      {/* Console Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/25 bg-[#0b1f3a] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/45 bg-[#261a06] text-amber-300">
            <AlertOctagon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              Problem Report Console (AI Incident Triage)
            </h2>
            <p className="text-[11px] text-slate-300">
              Natural-language incident reporting scoped to {user.companyName}
            </p>
          </div>
        </div>

        <span className="rounded-md border border-sky-400/35 bg-[#061224] px-2.5 py-1 font-mono text-[10px] font-semibold text-sky-300">
          {geminiLive ? "Live Gemini LLM" : "Demo Mode (Add GEMINI_API_KEY in .env)"}
        </span>
      </div>

      {/* Quick Scenario Prompts */}
      <div className="flex flex-wrap items-center gap-2 border-b border-sky-400/20 bg-[#08192f] px-4 py-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Quick Report:
        </span>
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={submitting}
            onClick={() => void submitReport(prompt)}
            className="rounded-lg border border-sky-400/30 bg-[#061224] px-2.5 py-1 text-[11px] text-sky-200 transition hover:border-sky-300/60 hover:bg-[#0b2342] disabled:opacity-50"
          >
            {prompt.slice(0, 48)}...
          </button>
        ))}
      </div>

      {/* Conversational Thread */}
      <div className="max-h-[380px] overflow-y-auto space-y-3 p-4 bg-[#061224]">
        {thread.map((item) => (
          <div
            key={item.id}
            className={`flex ${item.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                item.sender === "user"
                  ? "bg-[#007CC3] text-white"
                  : "border border-sky-400/30 bg-[#0b1f3a] text-slate-100"
              }`}
            >
              {item.sender === "assistant" && (
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  <Bot className="h-3 w-3" />
                  ARO Operations AI
                </div>
              )}
              <p>{item.text}</p>

              {/* Explicit Action Confirmation Log */}
              {item.actions && item.actions.length > 0 && (
                <div className="mt-2.5 space-y-1.5 border-t border-sky-400/25 pt-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
                    Actions Executed
                  </p>
                  {item.actions.map((act) => {
                    const Icon =
                      act.status === "applied"
                        ? Route
                        : act.status === "created"
                        ? Wrench
                        : act.status === "notified"
                        ? BellRing
                        : CheckCircle2;
                    return (
                      <div
                        key={act.id}
                        className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-[#06232a] px-2.5 py-1.5 text-[11px]"
                      >
                        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <div>
                          <p className="font-semibold text-emerald-200">{act.label}</p>
                          <p className="text-[10px] text-slate-300">{act.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}

        {submitting && (
          <div className="flex items-center gap-2 text-xs text-sky-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Triaging incident &amp; executing workflow actions...
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleFormSubmit}
        className="flex items-center gap-2 border-t border-sky-400/25 bg-[#081529] p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Report a blocked road, weather hazard, truck repair, or delayed pickup..."
          className="auth-input flex-1 rounded-xl px-3.5 py-2.5 text-xs"
        />
        <button
          type="submit"
          disabled={submitting || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#007CC3] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#008be0] disabled:opacity-50"
        >
          {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Report
        </button>
      </form>
    </section>
  );
}
