"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandLogo } from "@/components/shared/BrandLogo";
import {
  PiEye,
  PiEyeSlash,
  PiCheckCircle,
  PiBuildingOffice,
  PiUser,
  PiCalendarBlank,
  PiGraduationCap,
  PiSpinner,
  PiArrowLeft,
  PiPhone,
  PiEnvelope,
} from "react-icons/pi";
import { useAuth } from "@/lib/auth";

interface InstituteOption {
  id: string;
  name: string;
  slug: string;
  address?: string;
  phone?: string;
}

interface BatchOption {
  id: string;
  name: string;
  code?: string;
  subject?: string;
  classLevel?: string;
  availableSeats: number;
}

export default function StudentRegisterPage() {
  const router = useRouter();
  const { signInWithGoogle } = useAuth();

  const [googleLoading, setGoogleLoading] = useState(false);
  const [institutes, setInstitutes] = useState<InstituteOption[]>([]);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [loadingInstitutes, setLoadingInstitutes] = useState(true);
  const [loadingBatches, setLoadingBatches] = useState(false);

  // Form State
  const [selectedInstituteId, setSelectedInstituteId] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [gender, setGender] = useState("male");
  const [dob, setDob] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianRelation, setGuardianRelation] = useState("Father");
  const [address, setAddress] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successData, setSuccessData] = useState<{
    requestId: string;
    instituteName: string;
  } | null>(null);

  // Fetch active institutes
  useEffect(() => {
    async function loadInstitutes() {
      try {
        const res = await fetch("/api/public/institutes");
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setInstitutes(json.data);
          if (json.data.length === 1) {
            setSelectedInstituteId(json.data[0].id);
          }
        }
      } catch {
        setErrorMessage("Failed to load coaching institutes. Please refresh.");
      } finally {
        setLoadingInstitutes(false);
      }
    }
    loadInstitutes();
  }, []);

  // Fetch batches when institute is selected
  useEffect(() => {
    if (!selectedInstituteId) {
      setBatches([]);
      setSelectedBatchId("");
      return;
    }
    async function loadBatches() {
      setLoadingBatches(true);
      try {
        const res = await fetch(`/api/public/institutes/${selectedInstituteId}/batches`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setBatches(json.data);
        }
      } catch {
        // non-blocking
      } finally {
        setLoadingBatches(false);
      }
    }
    loadBatches();
  }, [selectedInstituteId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");

    if (!selectedInstituteId) {
      setErrorMessage("Please select your coaching institute.");
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      setErrorMessage("Please enter both first and last name.");
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (!phone.trim() || phone.trim().length < 10) {
      setErrorMessage("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setErrorMessage("Password must contain at least one uppercase letter.");
      return;
    }
    if (!/[a-z]/.test(password)) {
      setErrorMessage("Password must contain at least one lowercase letter.");
      return;
    }
    if (!/\d/.test(password)) {
      setErrorMessage("Password must contain at least one digit.");
      return;
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
      setErrorMessage("Password must contain at least one special character.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register-student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instituteId: selectedInstituteId,
          requestedBatchId: selectedBatchId || undefined,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          gender,
          dateOfBirth: dob || undefined,
          guardianName: guardianName.trim() || undefined,
          guardianPhone: guardianPhone.trim() || undefined,
          guardianRelation,
          address: address.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setSuccessData({
          requestId: json.data?.requestId || "REQ-XXXXXX",
          instituteName: json.data?.instituteName || "your coaching",
        });
      } else {
        setErrorMessage(json.error?.message || "Registration failed. Please check details.");
      }
    } catch {
      setErrorMessage("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // If successfully registered, show confirmation screen
  if (successData) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-6 sm:p-8 shadow-modal text-center space-y-5">
          <div className="w-16 h-16 bg-[rgba(31,111,84,0.1)] text-[var(--color-success)] rounded-full flex items-center justify-center mx-auto">
            <PiCheckCircle size={36} />
          </div>

          <div>
            <h2 className="font-heading font-700 text-2xl text-[var(--color-ink)]">Registration Submitted!</h2>
            <p className="text-sm text-[var(--color-ink-secondary)] mt-2">
              Your application has been received for{" "}
              <strong className="text-[var(--color-ink)]">{successData.instituteName}</strong>.
            </p>
          </div>

          <div className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 text-left space-y-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[var(--color-ink-muted)]">Application Request ID:</span>
              <span className="font-mono font-700 text-[var(--color-primary)]">{successData.requestId}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[var(--color-ink-muted)]">Registered Email:</span>
              <span className="font-medium text-[var(--color-ink)]">{email}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[var(--color-ink-muted)]">Status:</span>
              <span className="badge badge-gold">Pending Approval</span>
            </div>
          </div>

          <p className="text-xs text-[var(--color-ink-secondary)] leading-relaxed">
            The coaching owner/admin will review your admission request. Once approved, you can log in to the{" "}
            <strong>Student Portal</strong> using your email and password.
          </p>

          <div className="pt-2">
            <Button variant="primary" className="w-full" onClick={() => router.push("/login")}>
              Go to Login
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] py-8 px-4 sm:px-6 flex flex-col justify-center">
      <div className="max-w-2xl mx-auto w-full">
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="flex justify-center mb-3">
            <BrandLogo />
          </div>
          <h1 className="font-heading font-700 text-2xl sm:text-3xl text-[var(--color-ink)]">
            Student Admission Registration
          </h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            Apply for admission to your coaching institute online
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-lg)] p-6 sm:p-8 shadow-card">
          {/* Continue with Google — fastest path, auto-fills your details */}
          <div className="mb-6">
            <button
              type="button"
              onClick={() => { setGoogleLoading(true); signInWithGoogle("student"); }}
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
            <p className="text-[11px] text-[var(--color-ink-muted)] text-center mt-2">
              We&apos;ll auto-fill your name, email and photo — you only pick your coaching and enter your mobile &amp; guardian details.
            </p>
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--color-hairline)]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-[var(--color-surface)] px-3 text-[12px] text-[var(--color-ink-muted)]">or register with email</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {errorMessage && (
              <div className="p-3 bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.2)] rounded-[var(--radius-sm)] text-xs sm:text-sm text-[var(--color-danger)] font-medium">
                {errorMessage}
              </div>
            )}

            {/* Section 1: Coaching Institute Selection */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 border-b border-[var(--color-hairline)] pb-2">
                <PiBuildingOffice className="text-[var(--color-primary)]" size={18} />
                <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] uppercase tracking-wide">
                  1. Select Your Coaching Institute
                </h3>
              </div>

              <div>
                <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                  Coaching Institute <span className="text-[var(--color-danger)]">*</span>
                </label>
                {loadingInstitutes ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)] py-2">
                    <PiSpinner size={16} className="animate-spin text-[var(--color-primary)]" />
                    Loading registered institutes…
                  </div>
                ) : (
                  <select
                    value={selectedInstituteId}
                    onChange={(e) => setSelectedInstituteId(e.target.value)}
                    required
                    className="w-full h-11 px-3 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                  >
                    <option value="">-- Choose Coaching Institute --</option>
                    {institutes.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name} {inst.address ? `(${inst.address})` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {selectedInstituteId && (
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Preferred Batch / Course (Optional)
                  </label>
                  {loadingBatches ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)] py-2">
                      <PiSpinner size={14} className="animate-spin text-[var(--color-primary)]" />
                      Loading batches…
                    </div>
                  ) : batches.length > 0 ? (
                    <select
                      value={selectedBatchId}
                      onChange={(e) => setSelectedBatchId(e.target.value)}
                      className="w-full h-11 px-3 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                    >
                      <option value="">-- Select Target Batch (or assign later) --</option>
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} {b.subject ? `• ${b.subject}` : ""} {b.classLevel ? `(${b.classLevel})` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs text-[var(--color-ink-muted)] italic">
                      No open batches listed. Coaching owner will assign you after approval.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Section 2: Student Details */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 border-b border-[var(--color-hairline)] pb-2">
                <PiUser className="text-[var(--color-primary)]" size={18} />
                <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] uppercase tracking-wide">
                  2. Student Personal Information
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <Input
                  label="First Name"
                  placeholder="e.g. Rahul"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
                <Input
                  label="Last Name"
                  placeholder="e.g. Sharma"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <Input
                  label="Email Address (Used for Login)"
                  type="email"
                  placeholder="rahul@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <Input
                  label="Mobile Number"
                  type="tel"
                  placeholder="10-digit mobile"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Portal Login Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full h-11 px-3 pr-10 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                    >
                      {showPassword ? <PiEyeSlash size={16} /> : <PiEye size={16} />}
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-1">
                    At least 8 characters with an uppercase letter, a lowercase letter, a number and a special character.
                  </p>
                </div>
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full h-11 px-3 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Guardian Details */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2 border-b border-[var(--color-hairline)] pb-2">
                <PiGraduationCap className="text-[var(--color-primary)]" size={18} />
                <h3 className="font-heading font-600 text-sm text-[var(--color-ink)] uppercase tracking-wide">
                  3. Parent / Guardian & Address
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <Input
                  label="Parent / Guardian Name"
                  placeholder="Father / Mother Name"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                />
                <Input
                  label="Guardian Phone"
                  type="tel"
                  placeholder="10-digit mobile"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                />
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Relation
                  </label>
                  <select
                    value={guardianRelation}
                    onChange={(e) => setGuardianRelation(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)]"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                    <option value="Sibling">Sibling</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                  Residential Address
                </label>
                <textarea
                  placeholder="Enter house no, street, locality, city"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-18 px-3 py-2 text-sm bg-white border border-[var(--color-hairline)] rounded-[var(--radius-md)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-primary)] resize-none"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="pt-4 border-t border-[var(--color-hairline)] flex flex-col sm:flex-row items-center justify-between gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
              >
                <PiArrowLeft size={14} /> Already have an account? Back to Login
              </Link>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={submitting}
                className="w-full sm:w-auto"
                icon={submitting ? <PiSpinner size={16} className="animate-spin" /> : undefined}
              >
                {submitting ? "Submitting Application…" : "Submit Admission Request"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
