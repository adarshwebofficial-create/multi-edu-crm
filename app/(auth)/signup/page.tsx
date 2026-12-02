"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import {
  PiEye,
  PiEyeSlash,
  PiArrowRight,
  PiCheckCircle,
  PiShieldCheck,
} from "react-icons/pi";
import { BrandLogo } from "@/components/shared/BrandLogo";

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [instituteName, setInstituteName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  function validateForm(): boolean {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Name must be at least 2 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      e.email = "Enter a valid email address.";
    if (instituteName.trim().length < 2)
      e.instituteName = "Institute name must be at least 2 characters.";
    if (password.length < 8) e.password = "At least 8 characters.";
    if (!/[A-Z]/.test(password)) e.password = "Add at least one uppercase letter.";
    if (!/[a-z]/.test(password)) e.password = "Add at least one lowercase letter.";
    if (!/\d/.test(password)) e.password = "Add at least one digit.";
    if (!/[^A-Za-z0-9]/.test(password))
      e.password = "Add at least one special character.";
    if (password !== confirmPassword)
      e.confirmPassword = "Passwords do not match.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setFormError("");
    if (!validateForm()) return;
    setLoading(true);
    const result = await signup({
      name: name.trim(),
      email: email.trim(),
      instituteName: instituteName.trim(),
      password,
      confirmPassword,
    });
    if (result.success) {
      // New institutes always land on /onboarding (onboardingCompleted === false).
      // Going straight there avoids the bounce off /dashboard that the layout
      // gate used to perform, and keeps the funnel readable.
      router.push("/onboarding");
      router.refresh();
    } else {
      setFormError(result.error ?? "Could not create account.");
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex"
      style={{ background: "linear-gradient(160deg, #EEF2FF 0%, #F8F9FF 40%, #FFFFFF 100%)" }}
    >
      <div className="hidden lg:block w-[48%] relative" style={{ minHeight: "100vh" }}>
        <img
          src="/images/login-bg.webp"
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/65 to-transparent" />
        <div className="absolute top-0 left-0 z-10 px-10 pt-9">
          <BrandLogo size="lg" theme="dark" />
        </div>
        <div className="absolute inset-x-0 bottom-0 px-10 pb-10 pt-24 bg-gradient-to-t from-black/75 to-transparent">
          <p className="font-heading font-700 text-[28px] text-white leading-snug tracking-tight">
            Launch your institute.<br />
            <span className="text-[#93C5FD]">In 60 seconds.</span>
          </p>
          <p className="text-[14px] text-white/60 mt-2">
            Join 3,700+ coaching institutes on Expecto EduCRM.
          </p>
          <div className="mt-6 space-y-3">
            {[
              "Unlimited students, leads, batches & fees",
              "Secure bank-grade encryption for every record",
              "Built-in WhatsApp, SMS & parent portal",
            ].map((t) => (
              <div key={t} className="flex items-start gap-3 text-[14px] text-white/80">
                <PiCheckCircle
                  size={18}
                  className="text-[#93C5FD] flex-shrink-0 mt-0.5"
                />
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center px-6 py-10 lg:px-12">
        <div className="w-full max-w-[520px]">
          <div className="lg:hidden mb-7">
            <BrandLogo size="md" theme="light" />
          </div>

          <div className="mb-8">
            <h2 className="font-heading font-700 text-[30px] text-[var(--color-ink)] leading-tight tracking-tight mb-2">
              Create your institute
            </h2>
            <p className="text-[15px] text-[var(--color-ink-secondary)]">
              Start your 14-day free trial. No credit card required.
            </p>
          </div>

          <div className="bg-white/95 backdrop-blur-md rounded-[20px] border border-[#E5E9F5] shadow-[0_8px_40px_rgba(30,64,175,0.10)] px-7 lg:px-10 py-8">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Your Full Name"
                placeholder="e.g. Rajeev Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              {errors.name && (
                <p className="text-[12px] -mt-3 text-[var(--color-danger)]">
                  {errors.name}
                </p>
              )}

              <Input
                label="Work Email"
                type="email"
                placeholder="you@yourinstitute.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {errors.email && (
                <p className="text-[12px] -mt-3 text-[var(--color-danger)]">
                  {errors.email}
                </p>
              )}

              <Input
                label="Institute Name"
                placeholder="e.g. Apex Coaching Classes"
                value={instituteName}
                onChange={(e) => setInstituteName(e.target.value)}
                required
              />
              {errors.instituteName && (
                <p className="text-[12px] -mt-3 text-[var(--color-danger)]">
                  {errors.instituteName}
                </p>
              )}

              <div className="flex flex-col gap-2">
                <label className="font-heading text-[12px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)]">
                  Create Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    placeholder="Strong password (8+ chars, 1 uppercase, 1 digit, 1 symbol)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full h-11 px-4 pr-11 text-[15px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)] focus:shadow-[0_0_0_3px_var(--color-primary-light)] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors"
                  >
                    {showPass ? <PiEyeSlash size={18} /> : <PiEye size={18} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-[12px] text-[var(--color-danger)]">
                    {errors.password}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-heading text-[12px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)]">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full h-11 px-4 pr-11 text-[15px] bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)] focus:shadow-[0_0_0_3px_var(--color-primary-light)] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors"
                  >
                    {showConfirm ? <PiEyeSlash size={18} /> : <PiEye size={18} />}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p className="text-[12px] text-[var(--color-danger)]">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              {formError && (
                <div className="flex items-start gap-2 text-[13px] text-[var(--color-danger)] bg-[var(--color-danger-light)] border border-[rgba(220,38,38,0.2)] px-4 py-3 rounded-[var(--radius-md)]">
                  <span>⚠ {formError}</span>
                </div>
              )}

              <div className="flex items-start gap-2 text-[12px] text-[var(--color-ink-secondary)]">
                <PiShieldCheck
                  size={16}
                  className="text-[var(--color-success)] flex-shrink-0 mt-0.5"
                />
                <span>
                  Your data is encrypted with AES-256 and never shared with
                  third parties.
                </span>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full !h-12 !text-[15px] !font-700"
                loading={loading}
                icon={<PiArrowRight size={18} />}
                iconPosition="right"
              >
                {loading ? "Creating your account…" : "Create Institute"}
              </Button>
            </form>

            <p className="mt-6 text-center text-[14px] text-[var(--color-ink-muted)]">
              Already have an account?{" "}
              <a
                href="/login"
                className="text-[var(--color-primary-text)] hover:underline font-heading font-600"
              >
                Sign in →
              </a>
            </p>
          </div>

          <div className="lg:hidden flex items-center justify-center mt-7">
            <p className="text-[12px] text-[var(--color-ink-muted)]">
              © 2024 Expecto EduCRM · All rights reserved
            </p>
          </div>
          <div className="hidden lg:flex items-center justify-between mt-7 px-1">
            <p className="text-[13px] text-[var(--color-ink-muted)]">
              © 2024 Expecto EduCRM
            </p>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--color-success)]" />
              <p className="text-[13px] text-[var(--color-ink-muted)]">
                All systems operational
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
