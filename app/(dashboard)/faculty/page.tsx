"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { cn, getAvatarUrl } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import { useAuth } from "@/lib/auth";
import { getPlanConfig } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import {
  PiPlus, PiChalkboardTeacher, PiTrash,
  PiEnvelope, PiX, PiCheck, PiPhone,
  PiGraduationCap, PiBriefcase, PiBookOpen,
  PiCamera, PiUser, PiIdentificationCard,
  PiStar, PiWarning, PiLockKey,
} from "react-icons/pi";

interface ApiFaculty {
  id: string;
  membershipId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  phone?: string;
  photoUrl?: string;
  designation?: string;
  qualification?: string;
  experience?: string;
  subjects?: string[];
}

const ROLE_OPTIONS = [
  { value: "teacher", label: "Teacher / Faculty" },
  { value: "counselor", label: "Counselor" },
  { value: "accountant", label: "Accountant" },
  { value: "admin", label: "Administrator" },
];

const ROLE_LABELS: Record<string, { label: string; badge: string }> = {
  institute_owner: { label: "Owner", badge: "badge-gold" },
  admin: { label: "Admin", badge: "badge-danger" },
  teacher: { label: "Teacher / Faculty", badge: "badge-info" },
  counselor: { label: "Counselor", badge: "badge-success" },
  accountant: { label: "Accountant", badge: "badge-neutral" },
};

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const MAX = 320;
      const scale = Math.min(1, MAX / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = reject;
    img.src = url;
  });
}

const EMPTY_FORM = {
  name: "",
  email: "",
  phone: "",
  role: "teacher" as "admin" | "counselor" | "teacher" | "accountant",
  designation: "",
  qualification: "",
  experience: "",
  subjectsRaw: "",
  photoUrl: "",
  tempPassword: "",
};

export default function FacultyPage() {
  const [faculty, setFaculty] = useState<ApiFaculty[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState(EMPTY_FORM);

  const { user } = useAuth();
  const planConfig = getPlanConfig(user?.subscriptionPlan);

  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "growth" | "enterprise";
  }>({ open: false });

  const fetchFaculty = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/faculty");
      const json = await res.json();
      if (json.success) setFaculty(json.data || []);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchFaculty(); }, [fetchFaculty]);

  function handleAddStaffClick() {
    // Count only real staff (owner is a free seat beyond maxStaff, not a paid staff slot)
    const activeCount = faculty.filter(
      (f) => f.status !== "inactive" && f.role !== "institute_owner"
    ).length;
    if (activeCount >= planConfig.maxStaff) {
      setUpgradeModal({
        open: true,
        title: `Staff Limit Reached (${planConfig.maxStaff})`,
        message: `Aapne apni ${planConfig.name} plan ki ${planConfig.maxStaff} staff logins ki limit poori kar li hai. Aur team members add karne ke liye Growth ya Pro plan mein upgrade karein.`,
        recommendedPlan: planConfig.id === "starter" ? "growth" : "enterprise",
      });
      return;
    }
    openModal();
  }

  function openModal() {
    setFormData(EMPTY_FORM);
    setPhotoPreview("");
    setFormError(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setFormData(EMPTY_FORM);
    setPhotoPreview("");
    setFormError(null);
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      setPhotoPreview(dataUrl);
      setFormData((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch {
      // ignore
    }
  }

  async function handleAddFaculty(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        role: formData.role,
        designation: formData.designation,
        qualification: formData.qualification,
        experience: formData.experience,
        subjects: formData.subjectsRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        photoUrl: formData.photoUrl,
        tempPassword: formData.tempPassword,
      };
      const res = await fetch("/api/faculty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error?.message || "Failed to add faculty member.");
        return;
      }
      closeModal();
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
      fetchFaculty();
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(membershipId: string, name: string) {
    if (!confirm(`Remove ${name} from your institute?`)) return;
    try {
      const res = await fetch(`/api/faculty/${membershipId}`, { method: "DELETE" });
      if (res.ok) fetchFaculty();
    } catch {
      // silent
    }
  }

  return (
    <div className="max-w-[1100px] mx-auto">
      {/* Toast */}
      {savedToast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-success)] text-white font-heading font-600 text-sm shadow-float">
          <PiCheck size={15} /> Staff member added successfully
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Faculty & Staff</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            <span className="font-mono font-600">{faculty.length}</span> staff members in your institute
          </p>
        </div>
        <Button variant="primary" size="sm" icon={<PiPlus size={14} />} onClick={handleAddStaffClick}>
          Add Staff Member
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      ) : faculty.length === 0 ? (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8">
          <PiChalkboardTeacher size={32} className="mx-auto text-[var(--color-ink-muted)] mb-2" />
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No faculty members found</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 mb-4">Add your teachers and team members to manage batches & assignments.</p>
          <Button variant="primary" size="sm" onClick={handleAddStaffClick} icon={<PiPlus size={14} />}>
            Add Staff Member
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faculty.map((f) => {
            const roleCfg = ROLE_LABELS[f.role] || { label: f.role, badge: "badge-neutral" };
            const avatar = f.photoUrl || getAvatarUrl(f.name);
            return (
              <div
                key={f.membershipId}
                className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 flex flex-col justify-between hover:border-[var(--color-hairline-strong)] transition-all"
              >
                <div>
                  {/* Top row: avatar + name + role badge */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="relative flex-shrink-0">
                        <img
                          src={avatar}
                          alt={f.name}
                          className="w-12 h-12 rounded-full object-cover bg-[var(--color-canvas)] border border-[var(--color-hairline)]"
                        />
                        {f.role === "institute_owner" && (
                          <PiStar size={11} className="absolute -bottom-0.5 -right-0.5 text-[var(--color-gold)] bg-white rounded-full p-0.5" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">{f.name}</h3>
                        {f.designation && (
                          <p className="text-[11px] text-[var(--color-gold-text)] font-heading font-600">{f.designation}</p>
                        )}
                        <div className="flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)] mt-0.5">
                          <PiEnvelope size={11} />
                          <span className="truncate max-w-[180px]">{f.email}</span>
                        </div>
                      </div>
                    </div>
                    <span className={cn("badge text-[10px] flex-shrink-0", roleCfg.badge)}>
                      {roleCfg.label}
                    </span>
                  </div>

                  {/* Info chips */}
                  <div className="flex flex-wrap gap-2 mb-3">
                    {f.phone && (
                      <div className="flex items-center gap-1 text-[11px] text-[var(--color-ink-secondary)] bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-full px-2 py-0.5">
                        <PiPhone size={10} /> {f.phone}
                      </div>
                    )}
                    {f.qualification && (
                      <div className="flex items-center gap-1 text-[11px] text-[var(--color-ink-secondary)] bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-full px-2 py-0.5">
                        <PiGraduationCap size={10} /> {f.qualification}
                      </div>
                    )}
                    {f.experience && (
                      <div className="flex items-center gap-1 text-[11px] text-[var(--color-ink-secondary)] bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-full px-2 py-0.5">
                        <PiBriefcase size={10} /> {f.experience}
                      </div>
                    )}
                  </div>

                  {/* Subjects */}
                  {f.subjects && f.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {f.subjects.map((sub) => (
                        <span key={sub} className="inline-flex items-center gap-0.5 text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-gold-text)] bg-[rgba(182,134,60,0.08)] border border-[rgba(182,134,60,0.2)] rounded-full px-2 py-0.5">
                          <PiBookOpen size={9} /> {sub}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)]">
                  <span className="font-mono text-[11px]">
                    Joined: {new Date(f.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                  </span>
                  {f.role !== "institute_owner" && (
                    <button
                      onClick={() => handleRemove(f.membershipId, f.name)}
                      className="text-[var(--color-danger)] hover:underline flex items-center gap-1"
                    >
                      <PiTrash size={12} /> Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Add Staff Modal ───────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={closeModal} />
          <div className="relative z-10 bg-white border border-[var(--color-hairline)] rounded-[var(--radius-lg)] w-full max-w-[560px] shadow-2xl max-h-[90vh] overflow-y-auto">

            {/* Modal Header */}
            <div className="sticky top-0 z-10 bg-white flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[rgba(182,134,60,0.1)] flex items-center justify-center">
                  <PiIdentificationCard size={16} className="text-[var(--color-gold-text)]" />
                </div>
                <div>
                  <h3 className="font-heading font-700 text-sm text-[var(--color-ink)]">Add Staff Member</h3>
                  <p className="text-[10px] text-[var(--color-ink-muted)]">Fill in the professional details below</p>
                </div>
              </div>
              <button onClick={closeModal} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors">
                <PiX size={18} />
              </button>
            </div>

            <form onSubmit={handleAddFaculty} className="p-5 space-y-5">
              {formError && (
                <div className="flex items-start gap-2 bg-[rgba(179,67,45,0.08)] border border-[var(--color-danger)] rounded-[var(--radius-sm)] p-3 text-xs text-[var(--color-danger)]">
                  <PiWarning size={14} className="flex-shrink-0 mt-0.5" />
                  {formError}
                </div>
              )}

              {/* ── SECTION: Profile Photo ── */}
              <div>
                <p className="text-[10px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-muted)] mb-2">Profile Photo</p>
                <div className="flex items-center gap-4">
                  <div className="relative group">
                    <div
                      className="w-20 h-20 rounded-full overflow-hidden border-2 border-dashed border-[var(--color-hairline-strong)] bg-[var(--color-canvas)] cursor-pointer hover:border-[var(--color-gold)] transition-colors flex items-center justify-center"
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {photoPreview ? (
                        <img src={photoPreview} alt="preview" className="w-full h-full object-cover" />
                      ) : (
                        <PiUser size={28} className="text-[var(--color-ink-muted)]" />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--color-gold)] text-white flex items-center justify-center shadow-sm hover:opacity-90 transition-opacity"
                    >
                      <PiCamera size={11} />
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePhotoChange}
                    />
                  </div>
                  <div>
                    <p className="text-xs font-heading font-600 text-[var(--color-ink)] mb-0.5">Passport photo</p>
                    <p className="text-[11px] text-[var(--color-ink-muted)]">Click the circle to upload.<br />JPG / PNG — auto-compressed</p>
                    {photoPreview && (
                      <button
                        type="button"
                        onClick={() => { setPhotoPreview(""); setFormData((p) => ({ ...p, photoUrl: "" })); }}
                        className="text-[11px] text-[var(--color-danger)] hover:underline mt-1"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* ── SECTION: Basic Info ── */}
              <div>
                <p className="text-[10px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-muted)] mb-2 pb-1.5 border-b border-[var(--color-hairline)]">Basic Information</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Full Name *</label>
                    <Input
                      required
                      placeholder="e.g. Dr. Rajesh Kumar Sharma"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Email Address *</label>
                    <Input
                      required
                      type="email"
                      placeholder="faculty@institute.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Mobile Number</label>
                    <Input
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* ── SECTION: Professional Profile ── */}
              <div>
                <p className="text-[10px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-muted)] mb-2 pb-1.5 border-b border-[var(--color-hairline)]">Professional Profile</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Designation</label>
                    <Input
                      placeholder="e.g. Senior Faculty, HOD Physics"
                      value={formData.designation}
                      onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Experience</label>
                    <Input
                      placeholder="e.g. 8 years, 5+ years"
                      value={formData.experience}
                      onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Qualification</label>
                    <Input
                      placeholder="e.g. M.Sc Physics (IIT Delhi), B.Ed"
                      value={formData.qualification}
                      onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Subjects Taught</label>
                    <Input
                      placeholder="e.g. Physics, Chemistry, Mathematics (comma separated)"
                      value={formData.subjectsRaw}
                      onChange={(e) => setFormData({ ...formData, subjectsRaw: e.target.value })}
                    />
                    <p className="text-[10px] text-[var(--color-ink-muted)] mt-1">Separate multiple subjects with commas</p>
                  </div>
                </div>
              </div>

              {/* ── SECTION: Access & Role ── */}
              <div>
                <p className="text-[10px] font-heading font-700 uppercase tracking-wider text-[var(--color-ink-muted)] mb-2 pb-1.5 border-b border-[var(--color-hairline)]">System Access & Role</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Role Assignment *</label>
                    <CustomSelect
                      value={formData.role}
                      onChange={(val) => setFormData({ ...formData, role: val as any })}
                      options={ROLE_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-heading font-600 uppercase tracking-wider text-[#1E293B] mb-1">Login Password</label>
                    <Input
                      type="password"
                      placeholder="Default: Expecto@2026"
                      value={formData.tempPassword}
                      onChange={(e) => setFormData({ ...formData, tempPassword: e.target.value })}
                    />
                  </div>
                </div>
                <div className="mt-2 flex items-start gap-1.5 text-[11px] text-[var(--color-ink-muted)] bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] px-3 py-2">
                  <PiWarning size={12} className="flex-shrink-0 mt-0.5 text-[var(--color-gold-text)]" />
                  Staff will login with their email + this password. Share credentials securely.
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-hairline)]">
                <Button variant="primary" size="md" className="flex-1" type="submit" disabled={saving}>
                  {saving ? "Adding Staff Member..." : "Add Staff Member"}
                </Button>
                <Button variant="ghost" size="md" type="button" onClick={closeModal}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Upgrade Modal */}
      <UpgradePlanModal
        isOpen={upgradeModal.open}
        onClose={() => setUpgradeModal({ open: false })}
        title={upgradeModal.title}
        message={upgradeModal.message}
        recommendedPlan={upgradeModal.recommendedPlan}
      />
    </div>
  );
}
