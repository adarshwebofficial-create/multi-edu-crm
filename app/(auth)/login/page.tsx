"use client";
import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth, landingRouteFor } from "@/lib/auth";
import { PiEye, PiEyeSlash, PiArrowRight, PiEnvelopeSimple, PiArrowLeft } from "react-icons/pi";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { LoginArtShowcase } from "@/components/ui/hand-drawn/LoginArtShowcase";

/** Reads ?error= from the URL and returns a human-readable message. */
function useGoogleError(): string {
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");
  if (!oauthError) return "";
  const messages: Record<string, string> = {
    google_cancelled:     "Google sign-in was cancelled.",
    google_failed:        "Google sign-in failed. Please try again.",
    google_suspended:     "Your account has been suspended.",
    google_banned:        "Your account has been banned.",
    google_no_membership: "No active institute membership found for your account.",
    owner_account:         "This email belongs to an institute owner account. Please sign in with your password or use a different Google account.",
  };
  return messages[oauthError] ?? "Sign-in failed. Please try again.";
}

/** Reads ?info= from the URL and returns a neutral notice message. */
function useGoogleInfo(): string {
  const searchParams = useSearchParams();
  const info = searchParams.get("info");
  if (!info) return "";
  const messages: Record<string, string> = {
    application_pending: "Your admission application is pending approval. You can log in once the coaching owner approves it.",
  };
  return messages[info] ?? "";
}

/** Thin wrapper so useSearchParams is always inside a Suspense boundary. */
function GoogleErrorBanner({ onError }: { onError: (msg: string) => void }) {
  const msg = useGoogleError();
  useEffect(() => {
    if (msg) onError(msg);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msg]);
  return null;
}

/** Neutral (non-error) notice banner driven by ?info=. */
function GoogleInfoBanner({ info }: { info: string }) {
  if (!info) return null;
  return (
    <div className="flex items-start gap-2 text-[13px] text-[#1D4ED8] bg-[#EFF6FF] border border-[rgba(29,78,216,0.2)] px-4 py-3 rounded-[var(--radius-md)]">
      <span>ℹ {info}</span>
    </div>
  );
}

/** Self-contained variant that reads ?info= itself (use inside Suspense). */
function GoogleInfoBannerWithSearch() {
  const info = useGoogleInfo();
  return <GoogleInfoBanner info={info} />;
}

export default function LoginPage() {
  const router   = useRouter();
  const { login, signInWithGoogle } = useAuth();
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [otpStep, setOtpStep]   = useState(false);
  const [otp, setOtp]           = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [error, setError]       = useState("");
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    setLoading(true);
    try {
      const result = await login(email.trim(), password, otpStep ? otp.trim() : undefined);
      if (result.requiresOtp) {
        setOtpStep(true);
        setCooldown(result.cooldownSeconds ?? 60);
      } else if (result.success) {
        // Forced funnel lives in landingRouteFor: /onboarding -> /subscribe -> /dashboard
        router.push(result.user ? landingRouteFor(result.user) : "/dashboard");
        router.refresh();
      } else {
        setError(result.error ?? "Invalid email or password.");
      }
    } catch {
      setError("Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError("");
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, purpose: "login" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setCooldown(json.data?.cooldownSeconds ?? 60);
      } else {
        const retry = json?.error?.details?.retryAfter;
        if (typeof retry === "number") setCooldown(retry);
        setError(json?.error?.message || "Could not resend OTP.");
      }
    } catch {
      setError("Could not resend OTP. Please try again.");
    } finally {
      setResending(false);
    }
  }

  /* ── Shared form JSX ─────────────────────────────── */
  const formContent = (
    <form onSubmit={handleLogin} className="space-y-4">
      {!otpStep ? (
        <>
          <Input
            label="Email"
            type="email"
            placeholder="you@yourinstitute.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="font-heading text-[12px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)]">
                Password
              </label>
              <button type="button" onClick={() => router.push("/forgot-password")} className="text-[13px] text-[#007AFF] hover:underline font-heading font-600">
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full h-11 px-4 pr-11 text-[15px] bg-white border border-[var(--color-hairline)] rounded-[10px] text-[var(--color-ink)] focus:outline-none focus:border-[#007AFF] focus:shadow-[0_0_0_4px_rgba(0,122,255,0.1)] transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors w-[20px] h-[20px] flex items-center justify-center"
              >
                {showPass ? <PiEyeSlash size={20} /> : <PiEye size={20} />}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[#007AFF]/[0.06] border border-[#007AFF]/20 flex items-start gap-3">
            <PiEnvelopeSimple size={20} className="text-[#007AFF] flex-shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--color-ink-secondary)]">
              <p className="font-heading font-600 text-[var(--color-ink)]">Verification Code Sent</p>
              <p className="mt-0.5">We sent a 6-digit login OTP to <strong>{email}</strong>.</p>
            </div>
          </div>

          <Input
            label="6-Digit Email OTP"
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter 6-digit OTP"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="font-mono text-center tracking-[0.35em] text-lg"
            required
          />

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => { setOtpStep(false); setOtp(""); setError(""); }}
              className="inline-flex items-center gap-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] font-heading font-500"
            >
              <PiArrowLeft size={13} /> Change email
            </button>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={cooldown > 0 || resending}
              className={cn(
                "font-heading font-600",
                cooldown > 0 || resending ? "text-[var(--color-ink-muted)] cursor-not-allowed" : "text-[#007AFF] hover:underline cursor-pointer"
              )}
            >
              {resending ? "Sending…" : cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
        </div>
      )}

      {/* Neutral ?info= notice (e.g. pending student application) */}
      <Suspense fallback={null}>
        <GoogleInfoBannerWithSearch />
      </Suspense>

      {error && (
        <div className="flex items-start gap-2 text-[13px] text-[var(--color-danger)] bg-[var(--color-danger-light)] border border-[rgba(220,38,38,0.2)] px-4 py-3 rounded-[var(--radius-md)]">
          <span>⚠ {error}</span>
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full !h-12 !text-[15px] !font-700"
        loading={loading}
        disabled={otpStep && otp.length !== 6}
        icon={<PiArrowRight size={18} />}
        iconPosition="right"
      >
        {loading
          ? otpStep ? "Verifying OTP…" : "Sending OTP…"
          : otpStep ? "Verify & Sign In" : "Continue"}
      </Button>

      {/* ── Google Sign-In ── */}
      {!otpStep && (
        <>
          <div className="relative my-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--color-hairline)]" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-white px-3 text-[12px] text-[var(--color-ink-muted)]">or</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => { setGoogleLoading(true); signInWithGoogle(); }}
            disabled={googleLoading}
            className="w-full h-11 flex items-center justify-center gap-3 rounded-[10px] border border-[var(--color-hairline)] bg-white hover:bg-[#F8F9FF] active:bg-[#EEF2FF] transition-colors text-[14px] font-heading font-600 text-[var(--color-ink)] shadow-sm disabled:opacity-60"
          >
            {googleLoading ? (
              <svg className="animate-spin h-4 w-4 text-[var(--color-ink-muted)]" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.2l6.8-6.8C35.8 2.5 30.2 0 24 0 14.7 0 6.7 5.4 2.9 13.3l7.9 6.1C12.6 13.2 17.9 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 6.9-10 6.9-17z"/>
                <path fill="#FBBC05" d="M10.8 28.6A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6L2.4 13.3A23.9 23.9 0 0 0 0 24c0 3.8.9 7.4 2.5 10.6l8.3-6z"/>
                <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.6 2.3-7.7 2.3-6.1 0-11.4-3.7-13.2-9.3l-8 6.1C6.6 42.6 14.7 48 24 48z"/>
              </svg>
            )}
            {googleLoading ? "Redirecting…" : "Continue with Google"}
          </button>
        </>
      )}
    </form>
  );

  return (
    <div className="min-h-screen flex">
      {/* Reads ?error= param — must be inside Suspense because it uses useSearchParams */}
      <Suspense fallback={null}>
        <GoogleErrorBanner onError={setError} />
      </Suspense>

      {/* ── LEFT PANEL (desktop only) ──────────────────── */}
      <div className="hidden lg:block w-[48%] relative" style={{ minHeight: "100vh" }}>
        <LoginArtShowcase />
      </div>

      {/* ── RIGHT PANEL ────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-h-screen" style={{ background: "linear-gradient(160deg, #EEF2FF 0%, #F8F9FF 40%, #FFFFFF 100%)" }}>

        {/* ── MOBILE LAYOUT ── */}
        <div className="lg:hidden flex flex-col min-h-screen relative">

          {/* Ambient dark gradient background with glowing orbs */}
          <div className="absolute inset-0 z-0 bg-[#0A0F1D] overflow-hidden">
            <div className="absolute -top-20 -left-20 w-72 h-72 bg-blue-600/30 rounded-full blur-[80px]" />
            <div className="absolute top-1/3 -right-20 w-60 h-60 bg-teal-500/20 rounded-full blur-[70px]" />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0A0F1D]/40 to-[#0A0F1D]" />
          </div>

          {/* Logo — top left over image */}
          <div className="relative z-10 flex items-center justify-between px-5 pt-12 pb-0">
            <BrandLogo size="md" theme="dark" />
          </div>

          {/* Tagline over image */}
          <div className="relative z-10 px-6 pt-10 pb-6 flex-1 flex flex-col justify-end">
            <p className="font-heading font-700 text-[22px] text-white leading-snug tracking-tight mb-1">
              Run your institute.
            </p>
            <p className="font-heading font-700 text-[22px] text-[#93C5FD] leading-snug tracking-tight mb-3">
              Not your spreadsheets.
            </p>
            <p className="text-[13px] text-white/55 mb-6">
              Trusted by 3,700+ coaching institutes across India.
            </p>

            {/* Floating form card */}
            <div className="bg-white/95 backdrop-blur-md rounded-[20px] shadow-[0_-4px_40px_rgba(0,0,0,0.25)] px-5 pt-6 pb-8">

              {/* Card heading */}
              <div className="mb-5">
                <h2 className="font-heading font-700 text-[22px] text-[var(--color-ink)] leading-tight tracking-tight mb-1">
                  Sign in
                </h2>
                <p className="text-[14px] text-[var(--color-ink-secondary)]">Welcome back. Let's get to work.</p>
              </div>

              {formContent}

              <div className="mt-5 pt-4 border-t border-[var(--color-hairline)] space-y-2 text-center text-[13px]">
                <div>
                  <a
                    href="/register/student"
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-[var(--radius-sm)] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7] font-heading font-600 transition-colors"
                  >
                    Are you a Student? Register for Coaching →
                  </a>
                </div>
                <p className="text-[var(--color-ink-muted)]">
                  Coaching Owner?{" "}
                  <a href="/signup" className="text-[#007AFF] hover:underline font-heading font-600">
                    Register Institute →
                  </a>
                </p>
              </div>
            </div>

            <p className="mt-5 text-center text-[12px] text-white/40">
              © {new Date().getFullYear()} Expecto EduCRM · All rights reserved
            </p>
          </div>
        </div>

        {/* ── DESKTOP LAYOUT ── */}
        <div className="hidden lg:flex flex-1 items-center justify-center px-12 py-10">
          <div className="w-full max-w-[520px]">

            {/* Heading outside card */}
            <div className="mb-8">
              <h2 className="font-heading font-700 text-[34px] text-[var(--color-ink)] leading-tight tracking-tight mb-2">
                Sign in to Expecto CRM
              </h2>
              <p className="text-[16px] text-[var(--color-ink-secondary)]">
                Welcome back. Let's get to work.
              </p>
            </div>

            {/* Card */}
            <div className="bg-white/95 backdrop-blur-md rounded-[20px] border border-[#E5E9F5] shadow-[0_8px_40px_rgba(30,64,175,0.10)] px-10 py-8">

              {formContent}

              <div className="mt-6 pt-5 border-t border-[var(--color-hairline)] space-y-2.5 text-center">
                <div>
                  <a
                    href="/register/student"
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-[var(--radius-md)] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7] font-heading font-600 text-[14px] transition-colors shadow-xs"
                  >
                    Are you a Student? Register for your Coaching →
                  </a>
                </div>
                <p className="text-[13px] text-[var(--color-ink-muted)]">
                  Coaching Owner?{" "}
                  <a href="/signup" className="text-[#007AFF] hover:underline font-heading font-600">
                    Register your Institute →
                  </a>
                </p>
              </div>
            </div>

            {/* Desktop footer (Clean, Notion/Google style) */}
            <div className="flex items-center justify-between mt-8 px-1 text-[13px] text-[var(--color-ink-muted)]">
              <p>© {new Date().getFullYear()} Expecto EduCRM</p>
              <div className="flex items-center gap-4 text-[12px]">
                <a href="#" className="hover:underline text-[var(--color-ink-muted)]">Privacy</a>
                <a href="#" className="hover:underline text-[var(--color-ink-muted)]">Terms</a>
                <a href="#" className="hover:underline text-[var(--color-ink-muted)]">Contact</a>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
