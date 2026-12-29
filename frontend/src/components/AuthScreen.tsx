"use client";

import { useState } from "react";
import { ArrowRight, Captions, Eye, EyeOff, Film, Loader2, Scissors, Sparkles } from "lucide-react";
import { loginAccount, registerAccount, type AuthUser } from "@/lib/auth";

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === "register") {
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    }

    setLoading(true);
    try {
      const user =
        mode === "register"
          ? await registerAccount({
              email: email.trim(),
              username: username.trim(),
              password,
              confirm_password: confirmPassword,
            })
          : await loginAccount({
              identifier: identifier.trim(),
              password,
            });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#090A0D] p-4 text-[#F8FAFC]">
      <div className="ambient-bg" aria-hidden="true" />

      <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#1F2430] bg-[#111318]/90 shadow-2xl shadow-black/60 backdrop-blur-xl md:grid-cols-2">
        {/* Left Feature Showcase (Desktop) */}
        <div className="relative hidden flex-col justify-between border-r border-[#1F2430] bg-gradient-to-br from-[#38BDF8]/12 via-[#111318] to-[#090A0D] p-8 md:flex">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#38BDF8] text-[#090A0D] shadow-lg shadow-[#38BDF8]/25">
              <Scissors className="h-5 w-5 stroke-[2.5]" />
            </div>
            <span className="text-base font-bold tracking-tight">ClipForge</span>
          </div>

          <div className="space-y-5">
            <h2 className="text-2xl font-bold leading-snug tracking-tight text-[#F8FAFC]">
              Turn long videos into{" "}
              <span className="text-[#38BDF8]">viral short clips</span> in minutes.
            </h2>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              Local-first clipping studio with exact 9:16, 1:1 &amp; 16:9 reframing, speaker-synced captions, and instant MP4 exports.
            </p>

            <div className="space-y-3 pt-1">
              {[
                { icon: Film, label: "Up to 20 clips per video in 480p, 720p, or 1080p" },
                { icon: Captions, label: "11 kinetic caption presets with live scale control" },
                { icon: Sparkles, label: "Private per-account workspace & clip library" },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-3 text-xs text-[#E2E8F0]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-[#94A3B8]/60">
            No watermarks · Direct local downloads
          </p>
        </div>

        {/* Right Auth Form */}
        <div className="flex flex-col justify-center p-6 sm:p-8">
          {/* Mobile Brand Header */}
          <div className="mb-6 flex flex-col items-center gap-2 text-center md:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#38BDF8] text-[#090A0D] shadow-lg shadow-[#38BDF8]/25">
              <Scissors className="h-5 w-5 stroke-[2.5]" />
            </div>
            <h1 className="text-lg font-bold tracking-tight">ClipForge</h1>
          </div>

          {/* Segmented Mode Toggle */}
          <div className="mb-6 grid grid-cols-2 rounded-full border border-[#1F2430] bg-[#090A0D] p-1">
            {(["login", "register"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setError(null);
                }}
                className={`rounded-full py-2 text-xs font-semibold transition ${
                  mode === tab
                    ? "bg-[#38BDF8] text-[#090A0D] shadow-sm shadow-[#38BDF8]/30"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                {tab === "login" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" ? (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#94A3B8]">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#1F2430] bg-[#090A0D] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/50 outline-none transition focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8]/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#94A3B8]">Username</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="yourhandle"
                    className="w-full rounded-xl border border-[#1F2430] bg-[#090A0D] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/50 outline-none transition focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8]/40"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#94A3B8]">Email or Username</label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or yourhandle"
                  className="w-full rounded-xl border border-[#1F2430] bg-[#090A0D] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/50 outline-none transition focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8]/40"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#94A3B8]">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#1F2430] bg-[#090A0D] px-3.5 py-2.5 pr-10 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/50 outline-none transition focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] transition hover:text-[#38BDF8]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#94A3B8]">Confirm Password</label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#1F2430] bg-[#090A0D] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/50 outline-none transition focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8]/40"
                />
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-[11px] text-red-400">Passwords do not match.</p>
                )}
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#38BDF8] py-2.5 text-sm font-semibold text-[#090A0D] shadow-lg shadow-[#38BDF8]/20 transition hover:bg-[#7DD3FC] active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {mode === "login" ? "Sign In" : "Create Account"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
