"use client";
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { useAuth, landingRouteFor } from "@/lib/auth";
import {
  PiArrowRight,
  PiArrowLeft,
  PiBuildings,
  PiPhone,
  PiEnvelope,
  PiMapPin,
  PiGlobe,
  PiCheckCircle,
  PiShieldCheck,
  PiSignOut,
  PiSpinner,
  PiCertificate,
  PiCheck,
  PiUploadSimple,
} from "react-icons/pi";
import { OnboardingProfileSpotArt, OnboardingContactSpotArt } from "@/components/ui/hand-drawn/OnboardingSpotArt";
import { OnboardingCelebrationModal } from "@/components/ui/hand-drawn/OnboardingCelebrationModal";

const INSTITUTE_CATEGORIES = [
  { id: "coaching", label: "Coaching & Test Prep", desc: "JEE, NEET, CUET & Competitive" },
  { id: "school", label: "K-12 School", desc: "Primary & Secondary Education" },
  { id: "college", label: "College / Academy", desc: "Higher Education & Degrees" },
  { id: "skill", label: "Skill & Languages", desc: "Coding, Arts & Vocational" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: authLoading, hydrated, refresh, logout } = useAuth();

  // Multi-step state: 1 = Institute Profile, 2 = Contact & Location
  const [step, setStep] = useState<1 | 2>(1);

  // Form Fields
  const [name, setName] = useState("");
  const [category, setCategory] = useState("coaching");
  const [phone, setPhone] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [logoPreview, setLogoPreview] = useState(""); // local object URL for instant preview
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Client-side size check — show friendly message
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Logo image is too large. Please use an image under 2 MB (JPG, PNG, or WebP).");
      return;
    }

    setLogoError(null);
    setLogoUploading(true);

    // Show instant local preview while upload happens in background
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    const previewUrl = URL.createObjectURL(file);
    setLogoPreview(previewUrl);
    setLogoUrl(""); // clear previous URL until new one comes back

    try {
      // Convert file to base64 data URI for upload API
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ file: base64, folder: "institutes/logos" }),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        setLogoError("Logo upload failed. Please try a different image and try again.");
        if (logoPreview) URL.revokeObjectURL(logoPreview);
        setLogoPreview("");
        return;
      }

      // Store the Cloudinary URL (short, permanent)
      setLogoUrl(json.data?.secure_url || json.secure_url || "");
    } catch {
      setLogoError("Could not upload logo. Please check your connection and try again.");
      if (logoPreview) URL.revokeObjectURL(logoPreview);
      setLogoPreview("");
    } finally {
      setLogoUploading(false);
    }
  }

  // Validation & Submission
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Revoke blob URL on unmount or when logoPreview changes (memory leak prevention)
  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  // Pre-fill from auth context once hydrated — runs only once
  const prefilled = React.useRef(false);  useEffect(() => {
    if (!hydrated || authLoading) return;

    // Don't redirect if the celebration modal is showing — let it handle navigation
    if (isSuccess) return;

    if (user?.onboardingCompleted) {
      router.push("/subscribe");
      return;
    }

    if (!user) {
      router.push("/login");
      return;
    }

    // Pre-fill only once — never overwrite what the user has typed
    if (!prefilled.current) {
      prefilled.current = true;
      if (user.instituteName) setName(user.instituteName);
      if (user.email) setSupportEmail(user.email);
    }
  }, [hydrated, authLoading, user, router, isSuccess]);

  // Derived Slug Preview
  const slugPreview = name
    ? name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40)
    : "your-institute";

  // Step 1 Validation
  function validateStep1(): boolean {
    const newErrors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) {
      newErrors.name = "Please enter an institute name (at least 2 characters).";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  // Step 2 Validation
  function validateStep2(): boolean {
    const newErrors: Record<string, string> = {};
    const cleanPhone = phone.trim().replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 7) {
      newErrors.phone = "Enter a valid phone number (at least 7 digits).";
    }
    if (!supportEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail.trim())) {
      newErrors.supportEmail = "Enter a valid official email address.";
    }
    if (!address.trim() || address.trim().length < 5) {
      newErrors.address = "Please enter your campus address (street, city, state, pin).";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  function handleContinue() {
    setServerError(null);
    if (validateStep1()) {
      setStep(2);
    }
  }

  async function handleFinalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);

    if (!validateStep1()) {
      setStep(1);
      return;
    }

    if (!validateStep2()) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        supportEmail: supportEmail.trim(),
        address: address.trim(),
        category,
        ...(website.trim() ? { website: website.trim() } : {}),
        ...(logoUrl ? { logoUrl } : {}),
      };

      const res = await fetch("/api/institute/onboarding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      let data: any = null;
      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        data = await res.json();
      } else {
        throw new Error(
          res.status === 404
            ? "Onboarding service endpoint was not reached. Please verify your connection."
            : `Server returned an unexpected response (${res.status}).`
        );
      }

      if (!res.ok || !data?.success) {
        setServerError(data?.error?.message || "Could not complete onboarding. Please review your details.");
        return;
      }

      // Show the celebration modal FIRST, then refresh the session. The order
      // matters: `isSuccess` short-circuits the redirect effect above, so the
      // freshly-loaded `onboardingCompleted: true` cannot yank the user to
      // /subscribe before the modal is on screen. The refresh is still needed
      // because the AuthProvider would otherwise keep serving the stale
      // `onboardingCompleted: false` from signup and bounce any later
      // client-side navigation back to this page.
      setIsSuccess(true);
      void refresh();
    } catch (err: any) {
      setServerError(err?.message || "A network error occurred. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!hydrated || authLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex flex-col items-center justify-center p-4">
        <div className="w-9 h-9 rounded-full border-2 border-[var(--color-primary)] border-t-transparent animate-spin mb-3" />
        <p className="font-heading font-600 text-sm text-[var(--color-ink-secondary)]">Loading workspace…</p>
      </div>
    );
  }

  // Don't blank the page while the celebration modal is visible
  if (!user || (user.onboardingCompleted && !isSuccess)) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] flex flex-col text-[var(--color-ink)] selection:bg-[var(--color-primary-light)]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[var(--color-surface)] border-b border-[var(--color-hairline)] px-6 lg:px-12 h-16 flex items-center justify-between shadow-[var(--shadow-card)]">
        <BrandLogo size="md" theme="light" />

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-[var(--color-surface-hover)] rounded-[var(--radius-sm)] border border-[var(--color-hairline)] text-xs font-heading font-600 text-[var(--color-ink-secondary)]">
            <span className="text-[var(--color-ink-muted)]">Workspace Setup</span>
            <span className="text-[var(--color-hairline-strong)]">/</span>
            <span className="text-[var(--color-primary)] font-bold">Step {step} of 2</span>
          </div>

          <div className="flex items-center gap-3 pl-3 border-l border-[var(--color-hairline)]">
            <div className="hidden md:block text-right text-xs">
              <p className="font-heading font-600 text-[var(--color-ink)] leading-tight">{user.name}</p>
              <p className="text-[11px] text-[var(--color-ink-muted)] truncate max-w-[150px]">{user.email}</p>
            </div>
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              title="Sign out"
              className="w-11 h-11 rounded-[var(--radius-sm)] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              <PiSignOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          
          {/* Left: Setup Wizard */}
          <div className="lg:col-span-7 space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-5 sm:p-6 shadow-[var(--shadow-card)]">
              <div className="flex-1">
                <p className="text-xs font-heading font-700 tracking-wide text-[var(--color-primary)] mb-1">
                  {step === 1 ? "Step 1 of 2 — Profile" : "Step 2 of 2 — Communications"}
                </p>
                <h1 className="font-heading font-700 text-2xl sm:text-3xl text-[var(--color-ink)] tracking-tight">
                  {step === 1 ? "Set up your institute profile" : "Official contact & premises"}
                </h1>
                <p className="text-sm text-[var(--color-ink-secondary)] mt-1.5 leading-relaxed">
                  {step === 1
                    ? "Define your institute identity. This configures your student portal URL, roll numbers, and admissions structure."
                    : "These details are used across student fee receipts, ID cards, and automated notifications."}
                </p>
              </div>
              <div className="hidden sm:block flex-shrink-0 w-36 h-28">
                {step === 1 ? (
                  <OnboardingProfileSpotArt className="w-full h-full" />
                ) : (
                  <OnboardingContactSpotArt className="w-full h-full" />
                )}
              </div>
            </div>

            {/* Stepper Progress Bar */}
            <div className="flex items-center gap-2 pt-1 pb-1">
              <div className={cn("h-1 flex-1 rounded-full transition-colors duration-200 ease-out", step >= 1 ? "bg-[var(--color-primary)]" : "bg-[var(--color-hairline)]")} />
              <div className={cn("h-1 flex-1 rounded-full transition-colors duration-200 ease-out", step >= 2 ? "bg-[var(--color-primary)]" : "bg-[var(--color-hairline)]")} />
            </div>

            {/* Error Notification Banner */}
            {serverError && (
              <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-light)] border border-[var(--color-danger)] text-[var(--color-ink-secondary)] text-xs sm:text-sm font-body flex items-start gap-3">
                <span className="text-[var(--color-danger)] font-bold text-base leading-none mt-0.5">!</span>
                <div className="flex-1 leading-snug">
                  <p className="font-heading font-700 text-[var(--color-ink)]">Something went wrong</p>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-secondary)]">
                    {/* Strip raw technical Mongoose/Zod details, show human message */}
                    {serverError.startsWith("Validation failed:")
                      ? "Please check your details and try again. If you uploaded a logo, try a smaller image (JPG/PNG under 2 MB)."
                      : serverError}
                  </p>
                </div>
              </div>
            )}

            {/* Form Card */}
            <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-6 sm:p-8 shadow-[var(--shadow-card)]">
              
              {/* STEP 1 */}
              {step === 1 && (
                <div className="space-y-6">
                  <div>
                    <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)] mb-2">
                      Institute Name <span className="text-[var(--color-danger)]">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--color-ink-muted)]">
                        <PiBuildings size={18} />
                      </div>
                      <input
                        type="text"
                        required
                        autoFocus
                        placeholder="e.g. Apex Science & Commerce Academy"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
                        }}
                        className={cn(
                          "w-full h-11 !pl-11 pr-4 text-sm font-body bg-[var(--color-canvas)] border rounded-[var(--radius-sm)] transition-[border-color,box-shadow,background-color] duration-150 ease-out",
                          "focus:bg-[var(--color-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-light)] focus:border-[var(--color-primary)]",
                          errors.name ? "border-[var(--color-danger)] bg-[var(--color-danger-light)]" : "border-[var(--color-hairline-strong)]"
                        )}
                      />
                    </div>
                    {errors.name && <p className="text-xs text-[var(--color-danger)] mt-1.5 font-medium">{errors.name}</p>}

                    {/* Workspace URL preview */}
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[var(--color-ink-secondary)]">
                      <span className="text-[var(--color-ink-muted)]">Portal URL:</span>
                      <span className="font-mono text-[var(--color-ink)] bg-[var(--color-surface-hover)] px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--color-hairline)]">
                        app.expecto.in/<span className="text-[var(--color-primary)] font-bold">{slugPreview}</span>
                      </span>
                    </div>
                  </div>

                  {/* Optional Institute Logo Upload */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)]">
                        Institute Logo <span className="text-[var(--color-ink-muted)] font-normal lowercase">(optional)</span>
                      </label>
                      {(logoUrl || logoPreview) && !logoUploading && (
                        <button
                          type="button"
                          onClick={() => { setLogoUrl(""); setLogoPreview(""); setLogoError(null); }}
                          className="text-xs font-medium text-[var(--color-danger)] hover:underline cursor-pointer"
                        >
                          Remove Logo
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-4 p-3 bg-[var(--color-canvas)] border border-[var(--color-hairline-strong)] rounded-[var(--radius-md)]">
                      {/* Preview box */}
                      <div className="w-12 h-12 rounded-[var(--radius-sm)] bg-[var(--color-surface)] border border-[var(--color-hairline-strong)] flex items-center justify-center overflow-hidden flex-shrink-0 shadow-[var(--shadow-card)] relative">
                        {logoUploading ? (
                          <div className="w-5 h-5 rounded-full border-2 border-[var(--color-primary)] border-t-transparent animate-spin" />
                        ) : (logoPreview || logoUrl) ? (
                          <img src={logoPreview || logoUrl} alt="Logo preview" className="w-full h-full object-contain p-0.5" />
                        ) : (
                          <PiBuildings size={22} className="text-[var(--color-ink-muted)]" />
                        )}
                        {/* Uploaded checkmark badge */}
                        {logoUrl && !logoUploading && (
                          <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center">
                            <PiCheckCircle size={10} className="text-white" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <input
                          type="file"
                          id="onboarding-logo-file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleLogoChange}
                          disabled={logoUploading}
                          className="hidden"
                        />
                        <label
                          htmlFor="onboarding-logo-file"
                          className={cn(
                            "inline-flex items-center gap-1.5 min-h-11 px-3 py-1.5 bg-[var(--color-surface)] border text-xs font-heading font-600 rounded-[var(--radius-sm)] transition-colors shadow-[var(--shadow-card)]",
                            logoUploading
                              ? "border-[var(--color-hairline-strong)] text-[var(--color-ink-muted)] cursor-not-allowed"
                              : "border-[var(--color-hairline-strong)] hover:border-[var(--color-primary)] text-[var(--color-ink)] hover:text-[var(--color-primary)] cursor-pointer"
                          )}
                        >
                          <PiUploadSimple size={14} />
                          {logoUploading ? "Uploading…" : logoUrl ? "Change Logo" : "Upload Logo"}
                        </label>
                        {logoUrl && !logoUploading ? (
                          <p className="text-[11px] text-emerald-600 font-medium mt-1">✓ Logo uploaded successfully</p>
                        ) : (
                          <p className="text-[11px] text-[var(--color-ink-secondary)] mt-1">
                            PNG, JPG or WebP · max 2MB · shown in header & receipts
                          </p>
                        )}
                        {/* Friendly logo error */}
                        {logoError && (
                          <p className="text-[11px] text-[var(--color-danger)] font-medium mt-1">{logoError}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Category Selector */}
                  <div>
                    <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)] mb-2">
                      Institute Type
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {INSTITUTE_CATEGORIES.map((cat) => {
                        const isSelected = category === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(cat.id)}
                            className={cn(
                              "p-3.5 text-left rounded-[var(--radius-md)] border transition-[border-color,background-color,box-shadow] duration-150 ease-out flex flex-col justify-between group cursor-pointer",
                              isSelected
                                ? "bg-[var(--color-primary-light)] border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]"
                                : "bg-[var(--color-surface)] border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)] hover:bg-[var(--color-surface-hover)]"
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <p className={cn("font-heading font-700 text-sm", isSelected ? "text-[var(--color-primary)]" : "text-[var(--color-ink)]")}>
                                {cat.label}
                              </p>
                              {isSelected && <PiCheckCircle size={17} className="text-[var(--color-primary)]" />}
                            </div>
                            <p className="text-[11px] text-[var(--color-ink-secondary)] mt-1 line-clamp-1">{cat.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[var(--color-hairline)] flex justify-end">
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={handleContinue}
                      disabled={logoUploading}
                      className="px-6 text-sm"
                      icon={logoUploading ? <PiSpinner size={16} className="animate-spin" /> : <PiArrowRight size={16} />}
                      iconPosition="right"
                    >
                      {logoUploading ? "Uploading Logo…" : "Continue to Location"}
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 2 */}
              {step === 2 && (
                <form onSubmit={handleFinalSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Phone */}
                    <div>
                      <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)] mb-1.5">
                        Primary Contact / WhatsApp <span className="text-[var(--color-danger)]">*</span>
                      </label>
                      <div className="relative flex rounded-[var(--radius-sm)] border border-[var(--color-hairline-strong)] focus-within:border-[var(--color-primary)] focus-within:ring-2 focus-within:ring-[var(--color-primary-light)] transition-[border-color,box-shadow,background-color] duration-150 ease-out bg-[var(--color-canvas)] focus-within:bg-[var(--color-surface)] overflow-hidden h-11">
                        <span className="inline-flex items-center px-3.5 bg-[var(--color-surface-hover)] border-r border-[var(--color-hairline-strong)] text-xs font-mono font-semibold text-[var(--color-ink-secondary)] select-none">
                          +91
                        </span>
                        <input
                          type="tel"
                          required
                          autoFocus
                          placeholder="98765 43210"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (errors.phone) setErrors((prev) => ({ ...prev, phone: "" }));
                          }}
                          className="w-full h-full px-3 text-sm font-mono bg-transparent focus:outline-none placeholder:text-[var(--color-ink-muted)]"
                        />
                      </div>
                      {errors.phone && <p className="text-xs text-[var(--color-danger)] mt-1 font-medium">{errors.phone}</p>}
                    </div>

                    {/* Support Email */}
                    <div>
                      <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)] mb-1.5">
                        Official Support Email <span className="text-[var(--color-danger)]">*</span>
                      </label>
                      <div className="relative h-11">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--color-ink-muted)]">
                          <PiEnvelope size={17} />
                        </div>
                        <input
                          type="email"
                          required
                          placeholder="info@institute.com"
                          value={supportEmail}
                          onChange={(e) => {
                            setSupportEmail(e.target.value);
                            if (errors.supportEmail) setErrors((prev) => ({ ...prev, supportEmail: "" }));
                          }}
                          className="w-full h-full !pl-11 pr-3 text-sm font-body bg-[var(--color-canvas)] focus:bg-[var(--color-surface)] border border-[var(--color-hairline-strong)] rounded-[var(--radius-sm)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-light)] focus:border-[var(--color-primary)] transition-[border-color,box-shadow,background-color] duration-150 ease-out placeholder:text-[var(--color-ink-muted)]"
                        />
                      </div>
                      {errors.supportEmail && <p className="text-xs text-[var(--color-danger)] mt-1 font-medium">{errors.supportEmail}</p>}
                    </div>
                  </div>

                  {/* Campus Address */}
                  <div>
                    <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)] mb-1.5">
                      Campus / Center Address <span className="text-[var(--color-danger)]">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute top-3 left-3.5 pointer-events-none text-[var(--color-ink-muted)]">
                        <PiMapPin size={18} />
                      </div>
                      <textarea
                        required
                        rows={3}
                        placeholder="Building No, Floor, Street, Landmark, City, State - PIN"
                        value={address}
                        onChange={(e) => {
                          setAddress(e.target.value);
                          if (errors.address) setErrors((prev) => ({ ...prev, address: "" }));
                        }}
                        className="w-full !pl-11 pr-3 py-2.5 text-sm font-body bg-[var(--color-canvas)] focus:bg-[var(--color-surface)] border border-[var(--color-hairline-strong)] rounded-[var(--radius-sm)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-light)] focus:border-[var(--color-primary)] transition-[border-color,box-shadow,background-color] duration-150 ease-out resize-none leading-relaxed placeholder:text-[var(--color-ink-muted)]"
                      />
                    </div>
                    {errors.address && <p className="text-xs text-[var(--color-danger)] mt-1 font-medium">{errors.address}</p>}
                  </div>

                  {/* Website */}
                  <div>
                    <label className="block text-xs font-heading font-700 uppercase tracking-wide text-[var(--color-ink-secondary)] mb-1.5">
                      Website <span className="text-[var(--color-ink-muted)] font-normal lowercase">(optional)</span>
                    </label>
                    <div className="relative h-11">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--color-ink-muted)]">
                        <PiGlobe size={17} />
                      </div>
                      <input
                        type="url"
                        placeholder="https://yourcoaching.com"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                        className="w-full h-full !pl-11 pr-3 text-sm font-body bg-[var(--color-canvas)] focus:bg-[var(--color-surface)] border border-[var(--color-hairline-strong)] rounded-[var(--radius-sm)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-light)] focus:border-[var(--color-primary)] transition-[border-color,box-shadow,background-color] duration-150 ease-out placeholder:text-[var(--color-ink-muted)]"
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 border-t border-[var(--color-hairline)] flex items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="md"
                      onClick={() => setStep(1)}
                      icon={<PiArrowLeft size={16} />}
                      disabled={submitting}
                      className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                    >
                      Back
                    </Button>

                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={submitting || isSuccess}
                      className="px-6 text-sm"
                      icon={
                        submitting ? (
                          <PiSpinner size={16} className="animate-spin" />
                        ) : isSuccess ? (
                          <PiCheckCircle size={16} />
                        ) : (
                          <PiArrowRight size={16} />
                        )
                      }
                      iconPosition="right"
                    >
                      {submitting ? "Launching Workspace…" : isSuccess ? "Setup Verified!" : "Launch Institute Dashboard"}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right: Institutional ID Card / Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between text-xs font-heading font-700 text-[var(--color-ink-secondary)] uppercase tracking-wide px-1">
              <span>Workspace Identity</span>
              <span className="text-[11px] font-mono text-[var(--color-ink-muted)]">Live Preview</span>
            </div>

            {/* Official Workspace Credential Card */}
            <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] overflow-hidden shadow-[var(--shadow-card)]">
              {/* Header Banner */}
              <div className="bg-[var(--color-sidebar-bg)] p-5 text-white">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-[var(--radius-sm)] bg-white p-1 shadow-[var(--shadow-card)] overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {(logoPreview || logoUrl) ? (
                        <img
                          src={logoPreview || logoUrl}
                          alt="Logo"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Image
                          src="/logo.png"
                          alt="Logo"
                          width={40}
                          height={40}
                          className="w-full h-full object-contain"
                          unoptimized
                          priority
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-heading font-700 text-base !text-white leading-tight truncate">
                        {name || "Your Institute Name"}
                      </h3>
                      <p className="text-xs text-[var(--color-sidebar-muted)] capitalize mt-0.5">
                        {INSTITUTE_CATEGORIES.find((c) => c.id === category)?.label || "Coaching & Academy"}
                      </p>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/10 text-[var(--color-sidebar-muted)] border border-white/10 flex-shrink-0">
                    Verified
                  </div>
                </div>
              </div>

              {/* Card Body: Information Sheet */}
              <div className="p-5 space-y-4 text-xs font-body divide-y divide-[var(--color-hairline)]">
                <div className="flex justify-between items-center pt-0">
                  <span className="text-[var(--color-ink-muted)]">Portal URL</span>
                  <span className="font-mono text-[var(--color-primary)] font-medium truncate max-w-[200px]">
                    app.expecto.in/{slugPreview}
                  </span>
                </div>

                <div className="flex justify-between items-center pt-3">
                  <span className="text-[var(--color-ink-muted)]">Primary Phone</span>
                  <span className="font-mono font-medium text-[var(--color-ink)]">
                    {phone ? `+91 ${phone}` : "+91 98765 XXXXX"}
                  </span>
                </div>

                <div className="flex justify-between items-center pt-3">
                  <span className="text-[var(--color-ink-muted)]">Support Email</span>
                  <span className="font-mono font-medium text-[var(--color-ink)] truncate max-w-[190px]">
                    {supportEmail || "admin@institute.com"}
                  </span>
                </div>

                <div className="flex justify-between items-start pt-3">
                  <span className="text-[var(--color-ink-muted)] flex-shrink-0">Campus</span>
                  <span className="text-right text-[var(--color-ink)] font-medium line-clamp-2 max-w-[210px]">
                    {address || "Main Campus, City Road"}
                  </span>
                </div>
              </div>

              {/* Card Footer: Enterprise Security Stamp */}
              <div className="bg-[var(--color-canvas)] px-5 py-3 border-t border-[var(--color-hairline)] flex items-center justify-between text-xs text-[var(--color-ink-secondary)]">
                <div className="flex items-center gap-1.5 text-[var(--color-ink)] font-heading font-600">
                  <PiShieldCheck size={16} className="text-[var(--color-primary)]" />
                  <span>Expecto Multi-Tenant Cloud</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                  ID: {user.instituteSlug || "workspace"}
                </span>
              </div>
            </div>

            {/* Document Guarantee Box */}
            <div className="border border-[var(--color-hairline)] bg-[var(--color-surface)] rounded-[var(--radius-md)] p-4 text-xs text-[var(--color-ink-secondary)] space-y-2 shadow-[var(--shadow-card)]">
              <div className="flex items-center gap-2 font-heading font-700 text-[var(--color-ink)]">
                <PiCertificate size={16} className="text-[var(--color-primary)]" />
                <span>Default Documentation Setup</span>
              </div>
              <p className="text-[11px] text-[var(--color-ink-secondary)] leading-relaxed">
                Your institute branding and address will be pre-formatted on automated fee invoices, batch timetables, and student admission receipts.
              </p>
            </div>

          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs text-[var(--color-ink-muted)] border-t border-[var(--color-hairline)] bg-[var(--color-surface)]">
        Expecto EduCRM Platform · Enterprise Architecture
      </footer>

      {/* Hand-Drawn Celebration Modal with Dynamic Confetti.
          `key` remounts the modal whenever isOpen flips so its countdown
          starts fresh and the launch only ever fires once. */}
      <OnboardingCelebrationModal
        key={isSuccess ? "celebrating" : "idle"}
        isOpen={isSuccess}
        instituteName={name}
        slug={slugPreview}
        onProceed={() => router.push(landingRouteFor(user))}
      />
    </div>
  );
}
