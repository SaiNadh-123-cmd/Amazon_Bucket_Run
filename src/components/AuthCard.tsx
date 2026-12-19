"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Hash,
  Loader2,
  Lock,
  Mail,
  PackageSearch,
  Plus,
  RefreshCw,
  Truck,
  User,
} from "lucide-react";
import { CardSnowCap } from "@/components/SnowAccumulation";
import { useToast } from "@/components/ToastProvider";
import { WORKER_TYPES } from "@/lib/demo-accounts";
import type { DemoAccount, UserRole, WorkerType } from "@/types/auth";
import type { PublicCompany } from "@/types/domain";

export type AuthMode = "signin" | "signup";

interface AuthCardProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  role: UserRole;
  onRoleChange: (role: UserRole) => void;
  workerType: WorkerType;
  onWorkerTypeChange: (type: WorkerType) => void;
  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  lastFilledAccount: DemoAccount | null;
  onClearFilledBanner: () => void;
}

interface FieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
  companyId?: string;
  companyCode?: string;
  newCompanyName?: string;
  newCompanyCode?: string;
  workerType?: string;
}

const ROLE_OPTIONS: {
  id: UserRole;
  label: string;
  icon: typeof PackageSearch;
}[] = [
  { id: "consumer", label: "Consumer", icon: PackageSearch },
  { id: "supplier", label: "Supplier", icon: Building2 },
  { id: "worker", label: "Worker", icon: Truck },
];

function randomSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function AuthCard({
  mode,
  onModeChange,
  role,
  onRoleChange,
  workerType,
  onWorkerTypeChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
}: AuthCardProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState("");
  const [companies, setCompanies] = useState<PublicCompany[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const [companyCode, setCompanyCode] = useState("");

  // Supplier-only "+ Add New Company / Supplier" toggle
  const [addNewCompany, setAddNewCompany] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [newCompanyCode, setNewCompanyCode] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [workerMenuOpen, setWorkerMenuOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [submitAlert, setSubmitAlert] = useState<string | null>(null);

  const selectedWorkerMeta =
    WORKER_TYPES.find((item) => item.value === workerType) ?? WORKER_TYPES[0];
  const selectedCompany =
    companies.find((c) => c.id === selectedCompanyId) ?? companies[0] ?? null;

  useEffect(() => {
    let active = true;
    fetch("/api/companies")
      .then((res) => res.json())
      .then((data) => {
        if (!active || !Array.isArray(data.companies)) return;
        setCompanies(data.companies);
        if (data.companies.length > 0) {
          setSelectedCompanyId((prev) => prev || data.companies[0].id);
        }
      })
      .catch(() => {
        // Keep empty gracefully if request fails transiently
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const clearError = (key: keyof FieldErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const switchMode = (next: AuthMode) => {
    onModeChange(next);
    setErrors({});
    setInlineError(null);
    setSubmitAlert(null);
    setWorkerMenuOpen(false);
    setCompanyMenuOpen(false);
    if (next === "signin") setAddNewCompany(false);
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};
    const trimmedEmail = email.trim();

    if (mode === "signup") {
      if (!fullName.trim() || fullName.trim().length < 2) {
        next.fullName = "Full name is required.";
      }

      if (role === "supplier" && addNewCompany) {
        if (!newCompanyName.trim() || newCompanyName.trim().length < 2) {
          next.newCompanyName = "Company name is required.";
        }
        if (!/^\d{6}$/.test(newCompanyCode.trim())) {
          next.newCompanyCode = "Enter or generate a 6-digit code.";
        }
      } else if (role === "worker") {
        if (!companyCode.trim()) {
          next.companyCode = "Required to join your fleet (AGS demo: 988573).";
        } else if (!/^\d{6}$/.test(companyCode.trim())) {
          next.companyCode = "Company code must be 6 digits.";
        }
      } else {
        if (!selectedCompany?.id) {
          next.companyId = "Select a registered company.";
        }
        if (!companyCode.trim()) {
          next.companyCode = "Enter the 6-digit company code (AGS: 988573).";
        } else if (!/^\d{6}$/.test(companyCode.trim())) {
          next.companyCode = "Company code must be 6 digits.";
        }
      }
    }

    if (!trimmedEmail) {
      next.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = "Enter a valid email address.";
    }

    if (!password) {
      next.password = "Password is required.";
    } else if (mode === "signup" && password.length < 6) {
      next.password = "Password must be at least 6 characters.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    setInlineError(null);
    setSubmitAlert(null);
    setWorkerMenuOpen(false);
    setCompanyMenuOpen(false);

    if (!validate()) {
      showToast({
        variant: "error",
        title: "Check your form inputs",
        description: "Please fix the highlighted fields and try again.",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const endpoint = mode === "signin" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "signin"
          ? { email: email.trim(), password, role }
          : {
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              role,
              workerType: role === "worker" ? workerType.toLowerCase() : undefined,
              companyId: role !== "worker" && !addNewCompany ? selectedCompany?.id : undefined,
              companyCode: !addNewCompany ? companyCode.trim() : undefined,
              isNewCompany: role === "supplier" && addNewCompany,
              newCompanyName: role === "supplier" && addNewCompany ? newCompanyName.trim() : undefined,
              newCompanyCode: role === "supplier" && addNewCompany ? newCompanyCode.trim() : undefined,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setInlineError(data.error || "Authentication failed.");
        showToast({
          variant: "error",
          title: mode === "signin" ? "Sign In failed" : "Sign Up failed",
          description: data.error || "Please verify your credentials and try again.",
        });
        return;
      }

      const roleLabel =
        role === "worker"
          ? `Worker (${workerType})`
          : role.charAt(0).toUpperCase() + role.slice(1);

      const successMsg = data.createdCompany
        ? `Registered ${data.createdCompany.name} (Code: ${data.createdCompany.companyCode}). Redirecting...`
        : `${mode === "signin" ? "Signed in" : "Account created"} as ${roleLabel}. Redirecting...`;

      setSubmitAlert(successMsg);
      showToast({
        variant: "success",
        title: mode === "signin" ? "Welcome back" : "Account ready",
        description: successMsg,
      });

      router.push(data.redirectTo || `/dashboard/${role}`);
      router.refresh();
    } catch {
      const msg = "Network error while contacting the server. Please try again.";
      setInlineError(msg);
      showToast({ variant: "error", title: "Connection error", description: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="auth-glass-card rounded-2xl p-6 sm:p-7"
    >
      {/* Top accent bar */}
      <div className="auth-top-bar" aria-hidden="true"></div>

      {/* Static snow cap resting on the top border of the centered card */}
      <CardSnowCap />

      {/* Compact Mobile Theme Logo Header */}
      <div className="lg:hidden flex items-center gap-3 mb-4 pb-3 border-b border-sky-500/20">
        <div className="showcase-logo-card w-14 h-14 rounded-xl flex items-center justify-center p-1 shrink-0 overflow-hidden">
          <img
            src="/images/ags-logo.png"
            alt="Amazon Goods Services Logo"
            className="w-full h-full object-contain rounded-lg bg-white p-0.5"
          />
        </div>
        <div>
          <div className="text-sm font-bold text-white">Amazon Goods Services</div>
          <div className="text-xs text-[#38bdf8]">Logistics &amp; Fleet Portal</div>
        </div>
      </div>

      {/* Header */}
      <div className="space-y-1 mb-4">
        <div className="flex items-center gap-2 text-[11px] tracking-widest uppercase font-semibold text-sky-400">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
          <span>AMAZON GOODS SERVICES // LOGISTICS PORTAL</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          {mode === "signin" ? "Welcome back" : "Create account"}
        </h1>
        <p className="text-xs sm:text-sm text-slate-300">
          {mode === "signin"
            ? "Sign in to access your logistics control plane"
            : "Join your company fleet or register a new supplier"}
        </p>
      </div>

      {/* Role Switcher Tabs (Consumer / Supplier / Worker) */}
      <div
        className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#061224] border border-sky-500/30 mb-4"
        role="tablist"
        aria-label="Account Role"
      >
        {ROLE_OPTIONS.map((option) => {
          const selected = role === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                onRoleChange(option.id);
                setErrors({});
                setInlineError(null);
                setSubmitAlert(null);
                setWorkerMenuOpen(false);
                setCompanyMenuOpen(false);
                if (option.id !== "supplier") setAddNewCompany(false);
              }}
              className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selected
                  ? "text-white bg-[#007CC3]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Inline Error Banner */}
      {inlineError && (
        <div
          role="alert"
          className="mb-3.5 rounded-xl border border-rose-500/50 bg-[#2a0c18] px-3 py-2 text-xs text-rose-200"
        >
          {inlineError}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        {/* Dynamic Create Account Fields */}
        {mode === "signup" && (
          <>
            <div className="space-y-1">
              <label
                htmlFor="auth-fullname"
                className="block text-xs uppercase tracking-wider font-semibold text-slate-200"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Mercer"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearError("fullName");
                  }}
                  className={`auth-input w-full rounded-xl px-4 py-2.5 text-sm pl-10 ${
                    errors.fullName ? "auth-input-error" : ""
                  }`}
                />
              </div>
              {errors.fullName && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.fullName}</p>
              )}
            </div>

            {/* Worker Type dropdown (solid opaque Blue Ice, z-50) */}
            {role === "worker" && (
              <div className="space-y-1 relative z-40">
                <label
                  htmlFor="auth-worker-type"
                  className="block text-xs uppercase tracking-wider font-semibold text-slate-200"
                >
                  Worker Type
                </label>
                <div className="relative w-full">
                  <button
                    id="auth-worker-type"
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={workerMenuOpen}
                    onClick={() => setWorkerMenuOpen((prev) => !prev)}
                    className={`auth-input w-full rounded-xl py-2.5 flex items-center justify-between pl-10 pr-3.5 text-left ${
                      errors.workerType ? "auth-input-error" : ""
                    }`}
                  >
                    <Truck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">
                      {selectedWorkerMeta.label}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-sky-300 transition-transform duration-200 ${
                        workerMenuOpen ? "rotate-180 text-sky-200" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {workerMenuOpen && (
                      <motion.ul
                        role="listbox"
                        aria-label="Worker type options"
                        initial={{ opacity: 0, y: -4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.14 }}
                        className="absolute top-full left-0 w-full mt-1 z-50 overflow-hidden rounded-xl border border-sky-400/50 bg-[#07182e] p-1.5 shadow-2xl"
                      >
                        {WORKER_TYPES.map((type) => {
                          const active = type.value === workerType;
                          return (
                            <li key={type.value} role="option" aria-selected={active}>
                              <button
                                type="button"
                                onClick={() => {
                                  onWorkerTypeChange(type.value);
                                  clearError("workerType");
                                  setWorkerMenuOpen(false);
                                }}
                                className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition ${
                                  active
                                    ? "bg-[#007CC3] text-white"
                                    : "text-slate-100 hover:bg-[#0e2a4d]"
                                }`}
                              >
                                <div>
                                  <p className="text-xs font-semibold text-white">
                                    {type.label}
                                  </p>
                                  <p
                                    className={`mt-0.5 text-[11px] ${
                                      active ? "text-sky-100" : "text-slate-300"
                                    }`}
                                  >
                                    {type.summary}
                                  </p>
                                </div>
                                {active && (
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {/* Supplier-only "+ Add New Company / Supplier" toggle */}
            {role === "supplier" && (
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[11px] text-slate-300">
                  {addNewCompany ? "Registering new company" : "Joining existing company"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAddNewCompany((prev) => {
                      const next = !prev;
                      if (next && !newCompanyCode) {
                        setNewCompanyCode(randomSixDigitCode());
                      }
                      return next;
                    });
                    setErrors({});
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-[#061224] px-2 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-[#0e2a4d] hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  {addNewCompany ? "Select Existing" : "Add New Company / Supplier"}
                </button>
              </div>
            )}

            {/* New Company Fields (Supplier only when toggled) */}
            {role === "supplier" && addNewCompany ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="auth-new-company"
                    className="block text-xs uppercase tracking-wider font-semibold text-amber-200"
                  >
                    New Company Name
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-400" />
                    <input
                      id="auth-new-company"
                      type="text"
                      placeholder="NorthRidge Co."
                      value={newCompanyName}
                      onChange={(e) => {
                        setNewCompanyName(e.target.value);
                        clearError("newCompanyName");
                      }}
                      className={`auth-input w-full rounded-xl px-3 py-2.5 text-sm pl-9 ${
                        errors.newCompanyName ? "auth-input-error" : ""
                      }`}
                    />
                  </div>
                  {errors.newCompanyName && (
                    <p className="mt-1 text-[11px] text-rose-400">
                      {errors.newCompanyName}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="auth-new-company-code"
                    className="block text-xs uppercase tracking-wider font-semibold text-amber-200"
                  >
                    6-Digit Code
                  </label>
                  <div className="relative flex gap-1.5">
                    <div className="relative flex-1">
                      <Hash className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-400" />
                      <input
                        id="auth-new-company-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="6 digits"
                        value={newCompanyCode}
                        onChange={(e) => {
                          setNewCompanyCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                          clearError("newCompanyCode");
                        }}
                        className={`auth-input w-full rounded-xl px-2.5 py-2.5 text-sm font-mono pl-8 ${
                          errors.newCompanyCode ? "auth-input-error" : ""
                        }`}
                      />
                    </div>
                    <button
                      type="button"
                      title="Generate random 6-digit code"
                      onClick={() => {
                        setNewCompanyCode(randomSixDigitCode());
                        clearError("newCompanyCode");
                      }}
                      className="rounded-xl border border-sky-400/35 bg-[#061224] px-2.5 text-sky-300 transition hover:bg-[#0e2a4d] hover:text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {errors.newCompanyCode && (
                    <p className="mt-1 text-[11px] text-rose-400">
                      {errors.newCompanyCode}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Company Selector Dropdown (Consumer & Existing Supplier) */}
                {role !== "worker" && (
                  <div className="space-y-1 relative z-30">
                    <label
                      htmlFor="auth-company-select"
                      className="block text-xs uppercase tracking-wider font-semibold text-slate-200"
                    >
                      Company
                    </label>
                    <div className="relative w-full">
                      <button
                        id="auth-company-select"
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={companyMenuOpen}
                        onClick={() => setCompanyMenuOpen((prev) => !prev)}
                        className={`auth-input w-full rounded-xl py-2.5 flex items-center justify-between pl-10 pr-3.5 text-left ${
                          errors.companyId ? "auth-input-error" : ""
                        }`}
                      >
                        <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">
                          {selectedCompany?.name || "AGS"}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-sky-300 transition-transform duration-200 ${
                            companyMenuOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <AnimatePresence>
                        {companyMenuOpen && (
                          <motion.ul
                            role="listbox"
                            aria-label="Registered companies"
                            initial={{ opacity: 0, y: -4, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -4, scale: 0.98 }}
                            transition={{ duration: 0.14 }}
                            className="absolute top-full left-0 w-full mt-1 z-50 max-h-44 overflow-y-auto rounded-xl border border-sky-400/50 bg-[#07182e] p-1.5 shadow-2xl"
                          >
                            {(companies.length > 0
                              ? companies
                              : [{ id: "ags-fallback", name: "AGS", created_at: "" }]
                            ).map((comp) => {
                              const active = comp.id === selectedCompany?.id;
                              return (
                                <li key={comp.id} role="option" aria-selected={active}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCompanyId(comp.id);
                                      clearError("companyId");
                                      setCompanyMenuOpen(false);
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                                      active
                                        ? "bg-[#007CC3] text-white"
                                        : "text-slate-100 hover:bg-[#0e2a4d]"
                                    }`}
                                  >
                                    <span>{comp.name}</span>
                                    {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                                  </button>
                                </li>
                              );
                            })}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>
                    {errors.companyId && (
                      <p className="mt-1 text-[11px] text-rose-400">{errors.companyId}</p>
                    )}
                  </div>
                )}

                {/* Company Code Input (All non-new-company signups) */}
                <div className="space-y-1">
                  <label
                    htmlFor="auth-company-code"
                    className="block text-xs uppercase tracking-wider font-semibold text-slate-200"
                  >
                    Company Code {role === "worker" ? "(Required)" : ""}
                  </label>
                  <div className="relative">
                    <Hash className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400" />
                    <input
                      id="auth-company-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit code (AGS: 988573)"
                      value={companyCode}
                      onChange={(e) => {
                        setCompanyCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                        clearError("companyCode");
                      }}
                      className={`auth-input w-full rounded-xl px-4 py-2.5 text-sm font-mono pl-10 ${
                        errors.companyCode ? "auth-input-error" : ""
                      }`}
                    />
                  </div>
                  {errors.companyCode && (
                    <p className="mt-1 text-[11px] text-rose-400">{errors.companyCode}</p>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* Email */}
        <div className="space-y-1">
          <label
            htmlFor="auth-email"
            className="block text-xs uppercase tracking-wider font-semibold text-slate-200"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="name@amazongoods.io"
              value={email}
              onChange={(e) => {
                onEmailChange(e.target.value);
                clearError("email");
              }}
              className={`auth-input w-full rounded-xl px-4 py-2.5 text-sm pl-10 ${
                errors.email ? "auth-input-error" : ""
              }`}
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-[11px] text-rose-400">{errors.email}</p>
          )}
        </div>

        {/* Password */}
        <div className="space-y-1">
          <label
            htmlFor="auth-password"
            className="block text-xs uppercase tracking-wider font-semibold text-slate-200"
          >
            Password
          </label>
          <div className="relative auth-password-wrap">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              placeholder={
                mode === "signin"
                  ? "Enter your password"
                  : "Create password (min 6 chars)"
              }
              value={password}
              onChange={(e) => {
                onPasswordChange(e.target.value);
                clearError("password");
              }}
              className={`auth-input w-full rounded-xl px-4 py-2.5 pr-10 text-sm pl-10 ${
                errors.password ? "auth-input-error" : ""
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-0.5 bg-transparent border-0 text-slate-400 hover:text-sky-300 focus:outline-none transition-colors flex items-center justify-center"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4 pointer-events-none" />
              ) : (
                <Eye className="h-4 w-4 pointer-events-none" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-[11px] text-rose-400">{errors.password}</p>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full mt-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#007CC3] to-cyan-500 hover:from-[#008be0] hover:to-cyan-400 text-sm font-semibold text-white shadow-lg shadow-[#007CC3]/30 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span id="signin-btn-text">
                {mode === "signin" ? "Signing in..." : "Creating account..."}
              </span>
            </>
          ) : (
            <>
              <span id="signin-btn-text">
                {mode === "signin"
                  ? `Sign In as ${role.charAt(0).toUpperCase() + role.slice(1)}`
                  : `Create ${
                      role === "worker"
                        ? `${workerType} Account`
                        : `${role.charAt(0).toUpperCase() + role.slice(1)} Account`
                    }`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        {/* RBAC Roles Summary Box */}
        <div className="mt-3 p-3 rounded-xl bg-[#061224] border border-sky-500/30 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] tracking-wider uppercase text-sky-100 font-semibold">
              RBAC ACCESS
            </span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0e2d52] text-sky-300 border border-sky-400/40 font-semibold">
              ISOLATED
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px] leading-snug text-slate-300">
            <div>
              <span className="text-[#38bdf8] font-semibold">Consumer:</span> Track
              orders
            </div>
            <div>
              <span className="text-amber-300 font-semibold">Supplier:</span> Stock
              &amp; dispatch
            </div>
            <div>
              <span className="text-emerald-400 font-semibold">Worker:</span> Fleet
              &amp; routes
            </div>
          </div>
        </div>

        {/* Footer Mode Switch */}
        <p className="pt-1 text-center text-sm text-slate-300">
          {mode === "signin" ? (
            <>
              New to Amazon Goods Services?{" "}
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className="font-semibold text-[#38bdf8] hover:text-sky-300 hover:underline ml-1"
              >
                Create one
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="font-semibold text-[#38bdf8] hover:text-sky-300 hover:underline ml-1"
              >
                Sign in instead
              </button>
            </>
          )}
        </p>
      </form>

      {/* Inline Confirmation Alert */}
      <AnimatePresence initial={false}>
        {submitAlert && (
          <motion.div
            role="status"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/50 bg-[#06232a] px-3 py-2.5 text-xs text-emerald-100 mt-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span className="leading-relaxed">{submitAlert}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
