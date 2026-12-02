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
    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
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
                      placeholder="At least 6 characters"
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
