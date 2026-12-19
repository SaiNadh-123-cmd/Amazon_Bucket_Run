"use client";

import { useState, type FormEvent } from "react";
import { Bot, Loader2, Send, Sparkles, X } from "lucide-react";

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
      text: `Hi! I'm your Amazon Goods Services AI Assistant for ${companyName} (${role}${
        workerType ? ` — ${workerType}` : ""
      }). Ask me about low stock, active orders, winter weather, or route rerouting.`,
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
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: "assistant",
          text: data.reply || "I couldn't generate a response right now.",
          isDemoMode: data.isDemoMode,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: "assistant",
          text: "Connection interrupted. Please try asking again.",
          isDemoMode: true,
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
                <p className="text-xs font-bold text-white">AGS Gemini Assistant</p>
                <p className="text-[10px] text-sky-300">
                  {geminiLive ? "Live Gemini API" : "Demo Mode (Add GEMINI_API_KEY in .env)"}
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
