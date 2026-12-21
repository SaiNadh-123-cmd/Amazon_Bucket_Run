"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { loginVolunteer, type VolunteerRecord } from "@/lib/volunteer-store";

interface VolunteerLoginModalProps {
  open: boolean;
  targetVolunteer: VolunteerRecord | null;
  actionLabel?: string;
  onClose: () => void;
  onAuthenticated: (volunteer: VolunteerRecord) => void;
}

export function VolunteerLoginModal({
  open,
  targetVolunteer,
  actionLabel,
  onClose,
  onAuthenticated,
}: VolunteerLoginModalProps) {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && targetVolunteer) {
      setEmail(targetVolunteer.email);
      setPassword("");
      setError(null);
    }
  }, [open, targetVolunteer]);

  if (!open || !targetVolunteer) return null;

  const isDefaultRiya = targetVolunteer.email.toLowerCase() === "riya.sharma@amazonrelief.org";
  const isDefaultAman = targetVolunteer.email.toLowerCase() === "aman.sharma@amazonrelief.org";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginVolunteer(email, password);
      if (!res.ok || !res.volunteer) {
        setError(res.error || "Invalid credentials.");
        return;
      }
      showToast({
        variant: "success",
        title: `Authenticated as ${res.volunteer.fullName}`,
        description:
          res.backend === "dynamodb"
            ? "Verified directly in Amazon DynamoDB. Editing unlocked."
            : "Credentials verified. Editing unlocked immediately.",
      });
      onAuthenticated(res.volunteer);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#020813]/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-sky-400/45 bg-[#07162a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-sky-400/25 bg-[#0b1f3a] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Volunteer Login Required</h3>
              <p className="text-[11px] text-slate-300">
                Sign in as {targetVolunteer.fullName} to unlock edits
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-[#07162a] hover:text-white"
            aria-label="Close login modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {actionLabel && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Action blocked in Read-Only mode: <span className="font-semibold">{actionLabel}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Volunteer Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="auth-input w-full rounded-xl py-2.5 pl-9 pr-3 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter volunteer password"
                autoFocus
                required
                className="auth-input w-full rounded-xl py-2.5 pl-9 pr-10 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {(isDefaultRiya || isDefaultAman) && (
              <p className="mt-1.5 text-[11px] text-sky-300/90">
                Demo password hint:{" "}
                <code className="rounded bg-[#0b1f3a] px-1.5 py-0.5 font-mono text-sky-200">
                  {isDefaultRiya ? "Volunteer1@2026" : "Volunteer2@2026"}
                </code>
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-[#0b1f3a] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Stay Read-Only
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#007CC3] px-4 py-2 text-xs font-bold text-white hover:bg-[#008be0] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              Verify & Unlock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
