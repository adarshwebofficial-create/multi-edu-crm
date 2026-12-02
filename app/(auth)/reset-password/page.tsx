"use client";
import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PiArrowLeft, PiCheckCircle, PiWarning } from "react-icons/pi";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("No reset token found. Please request a new password reset link.");
    }
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(true);
        setTimeout(() => router.push("/login"), 3000);
      } else {
        setError(data.error?.message || "Failed to reset password.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const passwordStrength = (pw: string): { score: number; label: string; color: string } => {
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;

    if (score <= 2) return { score, label: "Weak", color: "var(--color-danger)" };
    if (score <= 4) return { score, label: "Medium", color: "var(--color-gold-text)" };
    return { score, label: "Strong", color: "var(--color-success)" };
  };

  const strength = passwordStrength(password);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-canvas)] px-4">
      <div className="w-full max-w-[400px]">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-6 shadow-sm">
          {!success ? (
            <>
              <div className="text-center mb-6">
                <h1 className="font-heading font-700 text-lg text-[var(--color-ink)]">Reset Password</h1>
                <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
                  Enter your new password below.
                </p>
              </div>

              {error && (
                <div className="mb-4 bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.25)] rounded-lg px-3 py-2 text-xs text-[var(--color-danger)] flex items-start gap-2">
                  <PiWarning size={14} className="mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink)] mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(null); }}
                    placeholder="Min 8 characters"
                    required
                    className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-primary)] font-body"
                  />
                  {password && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1 bg-[var(--color-hairline)] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${(strength.score / 6) * 100}%`, backgroundColor: strength.color }}
                        />
                      </div>
                      <span className="text-[10px] font-heading font-600" style={{ color: strength.color }}>
                        {strength.label}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink)] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => { setConfirmPassword(e.target.value); setError(null); }}
                    placeholder="Re-enter password"
                    required
                    className="w-full h-10 px-3 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-lg focus:outline-none focus:border-[var(--color-primary)] font-body"
                  />
                  {confirmPassword && password !== confirmPassword && (
                    <p className="text-[10px] text-[var(--color-danger)] mt-1">Passwords do not match</p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={loading || !token || !password || !confirmPassword || password !== confirmPassword}>
                  {loading ? "Resetting..." : "Reset Password"}
                </Button>
              </form>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="w-12 h-12 rounded-full bg-[rgba(34,153,84,0.08)] flex items-center justify-center mx-auto mb-3">
                <PiCheckCircle size={22} className="text-[var(--color-success)]" />
              </div>
              <h1 className="font-heading font-700 text-lg text-[var(--color-ink)]">Password Reset!</h1>
              <p className="text-sm text-[var(--color-ink-secondary)] mt-2">
                Your password has been updated. Redirecting to login...
              </p>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-[var(--color-hairline)] text-center">
            <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] font-heading font-500">
              <PiArrowLeft size={14} /> Back to Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-canvas)]">
        <p className="text-sm text-[var(--color-ink-muted)]">Loading...</p>
      </div>
    }>
      <ResetPasswordForm />
    </Suspense>
  );
}
