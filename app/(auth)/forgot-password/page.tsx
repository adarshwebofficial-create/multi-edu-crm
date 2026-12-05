"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PiArrowLeft, PiCheckCircle, PiEnvelopeSimple, PiLockKey } from "react-icons/pi";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"email" | "reset" | "done">("email");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function requestResetOtp() {
    setError(null);
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setStep("reset");
      setCooldown(json.data?.cooldownSeconds ?? 60);
      return true;
    }
    const retry = json?.error?.details?.retryAfter;
    if (typeof retry === "number") {
      setStep("reset");
      setCooldown(retry);
    }
    setError(json?.error?.message || "Something went wrong.");
    return false;
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      await requestResetOtp();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      await requestResetOtp();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setResending(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (otp.trim().length !== 6) {
      setError("Please enter the 6-digit OTP.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setStep("done");
      } else {
        setError(json?.error?.message || "Could not reset password.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-[420px]">
        <div className="apple-card p-6 sm:p-7">
          {step === "email" && (
            <>
              <div className="text-center mb-6">
                <div className="w-12 h-12 rounded-2xl bg-[#007AFF]/10 flex items-center justify-center mx-auto mb-3">
                  <PiEnvelopeSimple size={22} className="text-[#007AFF]" />
                </div>
                <h1 className="font-heading font-700 text-xl text-[var(--color-ink)]">Forgot Password?</h1>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                  Enter your registered email and we&apos;ll send a 6-digit reset OTP.
                </p>
              </div>

              {error && (
                <div className="mb-4 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-xl px-3 py-2 text-xs text-[#FF3B30]">
                  {error}
                </div>
              )}

              <form onSubmit={handleSendOtp} className="space-y-4">
                <Input
                  label="Email Address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
                <Button type="submit" className="w-full" disabled={loading || !email.trim()}>
                  {loading ? "Sending OTP…" : "Send Reset OTP"}
                </Button>
              </form>
            </>
          )}

          {step === "reset" && (
            <>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-2xl bg-[#007AFF]/10 flex items-center justify-center mx-auto mb-3">
                  <PiLockKey size={22} className="text-[#007AFF]" />
                </div>
                <h1 className="font-heading font-700 text-xl text-[var(--color-ink)]">Enter Reset OTP</h1>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                  If an account exists for <strong>{email}</strong>, a 6-digit OTP has been sent.
                </p>
              </div>

              {error && (
                <div className="mb-4 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-xl px-3 py-2 text-xs text-[#FF3B30]">
                  {error}
                </div>
              )}

              <form onSubmit={handleResetPassword} className="space-y-4">
                <Input
                  label="6-Digit Email OTP"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="font-mono text-center tracking-[0.35em] text-lg"
                  required
                />

                <Input
                  label="New Password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                />

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => { setStep("email"); setOtp(""); setError(null); }}
                    className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] font-heading font-500"
                  >
                    ← Change email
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

                <Button type="submit" className="w-full" disabled={loading || otp.length !== 6}>
                  {loading ? "Resetting…" : "Reset Password"}
                </Button>
              </form>
            </>
          )}

          {step === "done" && (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#34C759]/12 flex items-center justify-center mx-auto">
                <PiCheckCircle size={24} className="text-[#34C759]" />
              </div>
              <div>
                <h1 className="font-heading font-700 text-lg text-[var(--color-ink)]">Password Reset Complete</h1>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                  Your password has been updated. You can now sign in with your new password.
                </p>
              </div>
              <Button className="w-full" onClick={() => router.push("/login")}>
                Go to Login
              </Button>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-black/[0.06] text-center">
            <Link href="/login" className="inline-flex items-center gap-1.5 text-xs font-heading font-600 text-[#007AFF] hover:underline">
              <PiArrowLeft size={13} /> Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
