"use client";
import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { getAvatarUrl, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  PiMagnifyingGlass, PiPlus, PiArrowRight, PiWhatsappLogo, PiX, PiUserPlus,
  PiGraduationCap, PiUser, PiUsersThree, PiCurrencyInr, PiCheck, PiCalendarBlank,
  PiClock, PiBuildings, PiSpinner, PiClipboardText, PiPhone, PiEnvelope, PiMapPin, PiCamera, PiIdentificationCard, PiUploadSimple, PiWarning,
  PiKey, PiEye, PiEyeSlash, PiFileText, PiCheckCircle, PiXCircle, PiDownloadSimple, PiLockKey,
} from "react-icons/pi";
import { useAuth } from "@/lib/auth";
import { getPlanConfig, hasPlanFeature } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";

// ── Types (aligned with PublicStudent API DTO) ─────────────────────────────────
interface ApiStudent {
  id: string;
  admissionNumber: string;
  photoUrl: string | null;
  avatar?: string | null;
  avatarUrl?: string | null;
  profileImage?: string | null;
  profilePictureUrl?: string | null;
  documents?: Array<{ id: string; title?: string; name?: string; type?: string; fileType?: string; fileUrl?: string; url?: string; fileSize?: string; uploadedAt?: string }>;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianRelation: string | null;
  stream: string | null;
  board: string | null;
  status: string;
  source: string | null;
  admissionDate: string | null;
  leadId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

function getStudentPhoto(s: ApiStudent): string | null {
  return s.photoUrl || s.avatar || s.avatarUrl || s.profileImage || s.profilePictureUrl || null;
}

interface Pagination {
  page: number; limit: number; total: number;
  totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean;
}

const STATUS_COLOR: Record<string, string> = {
  active: "var(--color-success)",
  inactive: "var(--color-ink-muted)",
  dropped: "var(--color-danger)",
  alumni: "var(--color-gold-text)",
};
const STATUS_LABEL: Record<string, string> = {
  active: "Active", inactive: "Inactive", dropped: "Dropped", alumni: "Alumni",
};
const SOURCE_LABEL: Record<string, string> = {
  walk_in: "Walk-in", whatsapp: "WhatsApp", meta_ads: "Meta Ads",
  google_ads: "Google Ads", referral: "Referral", website: "Website", other: "Other",
};

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "dropped", label: "Dropped" },
  { value: "alumni", label: "Alumni" },
];

const SOURCE_OPTIONS = [
  { value: "walk_in", label: "Walk-in" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "meta_ads", label: "Meta Ads" },
  { value: "google_ads", label: "Google Ads" },
  { value: "referral", label: "Referral" },
  { value: "website", label: "Website" },
  { value: "other", label: "Other" },
];

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const TARGET_EXAM_OPTIONS = [
  { value: "JEE Main & Advanced", label: "JEE Main & Advanced" },
  { value: "NEET UG", label: "NEET UG" },
  { value: "Class 10 Foundation", label: "Class 10 Foundation" },
  { value: "Class 12 Boards", label: "Class 12 Boards" },
  { value: "UPSC / Civil Services", label: "UPSC / Civil Services" },
  { value: "CUET", label: "CUET Entrance" },
  { value: "Other", label: "Other Stream" },
];

const INSTALLMENT_OPTIONS = [
  { value: "1", label: "Full Payment (1x)" },
  { value: "2", label: "2 Installments" },
  { value: "3", label: "3 Installments" },
  { value: "4", label: "4 Installments" },
  { value: "6", label: "6 Monthly" },
  { value: "10", label: "10 Monthly" },
  { value: "12", label: "12 Monthly" },
];

const EMPTY_FORM = {
  photoUrl: "",
  firstName: "", lastName: "", phone: "", email: "",
  dateOfBirth: "", gender: "male", address: "",
  admissionNumber: "", stream: "JEE Main & Advanced", board: "CBSE",
  source: "walk_in", admissionDate: new Date().toISOString().split("T")[0],
  guardianName: "", guardianPhone: "", guardianRelation: "Father",
  notes: "",
  // Advanced real-world options
  batchId: "",
  feePlanAmount: "",
  feeDiscount: "",
  installmentsCount: 1,
  // Student Portal Credentials
  portalAccess: true,
  portalEmail: "",
  portalPassword: "",
};

// ── File & Image Converter Helper ───────────────────────────────────────────
interface UploadedDocItem {
  id: string;
  name: string;
  type: string;
  fileUrl: string;
  fileSize?: string;
  fileName?: string;
}

function fileToDataUrl(file: File, maxDim = 400, quality = 0.85): Promise<string> {
  return new Promise((resolve) => {
    if (file.type === "application/pdf" || !file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result as string) || "");
          reader.onerror = () => resolve("");
          reader.readAsDataURL(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        URL.revokeObjectURL(url);
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string) || "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string) || "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    };
    img.src = url;
  });
}

export default function StudentsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const planConfig = getPlanConfig(user?.subscriptionPlan);
  const canUseWhatsApp = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "whatsAppAlerts"
  );
  const canExport = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "excelExport"
  );
  const canUseIdCards = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "idCardGenerator"
  );

  const [students, setStudents] = useState<ApiStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  // Plan upgrade modal
  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "growth" | "enterprise";
  }>({ open: false });

  // Sub-tabs: All Enrolled vs Pending Approvals
  const [activeMainTab, setActiveMainTab] = useState<"enrolled" | "approvals">("enrolled");
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);
  const [loadingApprovals, setLoadingApprovals] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState<any | null>(null);
  const [approvalAction, setApprovalAction] = useState<"approve" | "reject" | null>(null);
  const [approvalBatchId, setApprovalBatchId] = useState("");
  const [approvalAdmNumber, setApprovalAdmNumber] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [processingApproval, setProcessingApproval] = useState(false);

  // Create modal
  const [showForm, setShowForm] = useState(false);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [availableBatches, setAvailableBatches] = useState<{ id: string; name: string; course: string; timing: string | null }[]>([]);
  // File uploads
  const [studentPhoto, setStudentPhoto] = useState<File | null>(null);
  const [studentPhotoPreview, setStudentPhotoPreview] = useState<string | null>(null);
  const [studentAadhaarFile, setStudentAadhaarFile] = useState<File | null>(null);
  const [guardianAadhaarFile, setGuardianAadhaarFile] = useState<File | null>(null);
  const [marksheetFile, setMarksheetFile] = useState<File | null>(null);
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocItem[]>([]);
  const [showDocModal, setShowDocModal] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocType, setNewDocType] = useState("marksheet");
  const [showPortalPassword, setShowPortalPassword] = useState(false);
  const [phoneDuplicate, setPhoneDuplicate] = useState<{ exists: boolean; student?: { fullName: string; admissionNumber: string } } | null>(null);
  const [phoneChecking, setPhoneChecking] = useState(false);

  // Instant phone duplicate check (as soon as user types, debounce 400ms)
  useEffect(() => {
    const phone = formData.phone.trim();
    if (!showForm || activeStep !== 1 || phone.length < 7) {
      setPhoneDuplicate(null);
      return;
    }
    const t = setTimeout(async () => {
      setPhoneChecking(true);
      try {
        const res = await fetch(`/api/students/check-phone?phone=${encodeURIComponent(phone)}`);
        const json = await res.json();
        if (json.success) {
          if (json.data.exists) setPhoneDuplicate({ exists: true, student: json.data.student });
          else setPhoneDuplicate({ exists: false });
        }
      } catch {
        // silent
      } finally {
        setPhoneChecking(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [formData.phone, showForm, activeStep]);

  // Fetch batches for allocation
  useEffect(() => {
    async function loadBatches() {
      try {
        const res = await fetch("/api/batches?limit=100");
        const json = await res.json();
        if (json.success && json.data?.data) {
          setAvailableBatches(json.data.data);
        }
      } catch {
        // silent
      }
    }
    loadBatches();
  }, []);

  // ── Fetch ────────────────────────────────────────────────────────────────────
  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (search) params.set("search", search);
      if (filterStatus !== "all") params.set("status", filterStatus);
      const res = await fetch(`/api/students?${params}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Failed to load students.");
        setStudents([]);
        return;
      }
      setStudents(json.data.data || []);
      setPagination(json.data.pagination || null);
    } catch {
      setError("Network error. Please try again.");
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [search, filterStatus]);

  useEffect(() => {
    const t = setTimeout(fetchStudents, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [fetchStudents, search]);

  // Fetch pending registrations for approval
  const fetchApprovals = useCallback(async () => {
    setLoadingApprovals(true);
    try {
      const res = await fetch("/api/students/approvals");
      const json = await res.json();
      if (res.ok && json.success) {
        setPendingApprovals(json.data || []);
      }
    } catch {
      // silent
    } finally {
      setLoadingApprovals(false);
    }
  }, []);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  async function handleApprovalSubmit() {
    if (!selectedApproval || !approvalAction) return;
    setProcessingApproval(true);
    try {
      const res = await fetch("/api/students/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedApproval.id,
          action: approvalAction,
          batchId: approvalBatchId || undefined,
          admissionNumber: approvalAdmNumber.trim() || undefined,
          rejectionReason: rejectionReason.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSelectedApproval(null);
        setApprovalAction(null);
        setRejectionReason("");
        setApprovalAdmNumber("");
        setApprovalBatchId("");
        fetchApprovals();
        fetchStudents();
      } else {
        alert(json.error?.message || "Failed to process approval.");
      }
    } catch {
      alert("Network error. Please try again.");
    } finally {
      setProcessingApproval(false);
    }
  }

  // ── Create ───────────────────────────────────────────────────────────────────
  async function handleCreate() {
    if (activeStep !== 3) return; // Only submit on the final step
    if (phoneDuplicate?.exists) {
      setFormError(`Cannot enroll: phone ${formData.phone} already exists for ${phoneDuplicate.student?.fullName}. Please use a different number.`);
      setActiveStep(1);
      return;
    }
    setFormSaving(true);
    setFormError(null);

    // Build multipart FormData to stream directly to Cloudinary via backend
    const fd = new FormData();
    fd.append("firstName", formData.firstName.trim());
    fd.append("lastName", formData.lastName.trim());
    fd.append("phone", formData.phone.trim());
    fd.append("gender", formData.gender);
    fd.append("source", formData.source);
    if (formData.email?.trim()) fd.append("email", formData.email.trim());
    if (formData.dateOfBirth) fd.append("dateOfBirth", formData.dateOfBirth);
    if (formData.address?.trim()) fd.append("address", formData.address.trim());
    if (formData.stream?.trim()) fd.append("stream", formData.stream.trim());
    if (formData.board?.trim()) fd.append("board", formData.board.trim());
    if (formData.guardianName?.trim()) fd.append("guardianName", formData.guardianName.trim());
    if (formData.guardianPhone?.trim()) fd.append("guardianPhone", formData.guardianPhone.trim());
    if (formData.guardianRelation?.trim()) fd.append("guardianRelation", formData.guardianRelation.trim());
    if (formData.admissionDate) fd.append("admissionDate", formData.admissionDate);
    if (formData.notes?.trim()) fd.append("notes", formData.notes.trim());
    if (formData.admissionNumber?.trim()) fd.append("admissionNumber", formData.admissionNumber.trim());

    // Portal login account
    if (formData.portalAccess) {
      fd.append("portalAccess", "true");
      fd.append("portalEmail", (formData.portalEmail || formData.email || "").trim());
      fd.append("portalPassword", formData.portalPassword || "Student@123");
    }

    // Attach profile photo file (or fallback dataUrl)
    if (studentPhoto) {
      fd.append("profile_photo", studentPhoto);
    } else if (formData.photoUrl) {
      fd.append("photoUrl", formData.photoUrl);
    }

    // Attach document files
    if (studentAadhaarFile) {
      fd.append("aadhaar_card", studentAadhaarFile);
    }
    if (guardianAadhaarFile) {
      fd.append("parents_aadhaar", guardianAadhaarFile);
    }
    if (marksheetFile) {
      fd.append("marksheet", marksheetFile);
    }

    // Attach any extra document items
    const extraDocs = uploadedDocs.filter(
      (d) => d.type !== "aadhaar_student" && d.type !== "aadhaar_guardian" && d.type !== "marksheet"
    );
    if (extraDocs.length > 0) {
      fd.append("documents", JSON.stringify(extraDocs));
    }

    try {
      // 1. Create Student via multipart FormData
      const res = await fetch("/api/students", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFormError(json.error?.message || "Failed to create student.");
        return;
      }

      const createdStudentId = json.data?.id;

      // Immediately close form on success - batch/fee are background best-effort
      setShowForm(false);
      setFormData(EMPTY_FORM);
      setActiveStep(1);
      setStudentPhoto(null);
      setStudentPhotoPreview(null);
      setStudentAadhaarFile(null);
      setGuardianAadhaarFile(null);
      setMarksheetFile(null);
      setUploadedDocs([]);
      setFormError(null);
      fetchStudents();

      // 2. Optional Batch Enrollment (background, don't block close)
      if (createdStudentId && formData.batchId) {
        fetch(`/api/batches/${formData.batchId}/students`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studentIds: [createdStudentId] }),
        }).catch(() => {});
      }

      // 3. Optional Fee Plan Assignment (background)
      if (createdStudentId && formData.feePlanAmount && Number(formData.feePlanAmount) > 0) {
        fetch("/api/fees/assign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: createdStudentId,
            batchId: formData.batchId || undefined,
            totalAmount: Number(formData.feePlanAmount),
            discountAmount: Number(formData.feeDiscount) || 0,
            installmentsCount: Number(formData.installmentsCount) || 1,
          }),
        }).catch(() => {});
      }
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setFormSaving(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  function handleEnrollClick() {
    const currentCount = pagination?.total ?? students.length;
    if (currentCount >= planConfig.maxStudents) {
      setUpgradeModal({
        open: true,
        title: `Student Limit Reached (${planConfig.maxStudents})`,
        message: `Aapne apni ${planConfig.name} plan ki ${planConfig.maxStudents} students ki limit poori kar li hai. Aur students add karne ke liye Growth ya Pro plan mein upgrade karein.`,
        recommendedPlan: planConfig.id === "starter" ? "growth" : "enterprise",
      });
      return;
    }
    setShowForm(true);
    setActiveStep(1);
    setFormData(EMPTY_FORM);
    setUploadedDocs([]);
    setStudentPhoto(null);
    setStudentPhotoPreview(null);
    setStudentAadhaarFile(null);
    setGuardianAadhaarFile(null);
    setMarksheetFile(null);
    setFormError(null);
    setPhoneDuplicate(null);
  }

  async function handleExportCsv() {
    if (!canExport) {
      setUpgradeModal({
        open: true,
        title: "Excel / CSV Export — Pro Feature",
        message: "Full student data export (Excel / CSV) sirf Pro Enterprise plan (₹100/mo) mein available hai. Upgrade karein aur 1-click mein poora data backup karein.",
        recommendedPlan: "enterprise",
      });
      return;
    }
    try {
      const res = await fetch("/api/export?type=students");
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `students-${new Date().toISOString().split("T")[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // silent
    }
  }

  return (
    <div className="max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Students</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            <span className="font-mono">{students.filter(s => s.status === "active").length}</span> active
            {pagination && <> · <span className="font-mono">{pagination.total}</span> total</>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={canUseIdCards ? <PiIdentificationCard size={15} /> : <PiLockKey size={14} />}
            onClick={() => {
              if (!canUseIdCards) {
                setUpgradeModal({
                  open: true,
                  title: "Student ID Card Generator — Pro Feature",
                  message: "QR-coded Student ID Card Generator sirf Pro Enterprise plan (₹100/mo) mein available hai. Upgrade karein aur bulk ID cards print karein.",
                  recommendedPlan: "enterprise",
                });
                return;
              }
              router.push("/students/id-cards");
            }}
            className="text-xs font-heading font-600"
          >
            <span className="hidden sm:inline">Print ID Cards</span>
            <span className="sm:hidden">ID Cards</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={canExport ? <PiDownloadSimple size={15} /> : <PiLockKey size={14} />}
            onClick={handleExportCsv}
            className="text-xs font-heading font-600 border-[#CBD5E1] bg-white hover:border-[#1E40AF]"
          >
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">Export</span>
          </Button>
          <Button
            variant="primary" size="sm" icon={<PiPlus size={14} />}
            onClick={handleEnrollClick}
          >
            <span className="hidden sm:inline">Enroll Student</span>
            <span className="sm:hidden">Enroll</span>
          </Button>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="flex items-center gap-2 mb-5 border-b border-[var(--color-hairline)] pb-2.5">
        <button
          onClick={() => setActiveMainTab("enrolled")}
          className={cn(
            "px-4 py-2 rounded-[var(--radius-sm)] text-sm font-heading font-600 transition-all flex items-center gap-2",
            activeMainTab === "enrolled"
              ? "bg-[var(--color-primary)] text-white shadow-sm"
              : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface)]"
          )}
        >
          All Enrolled ({pagination?.total || students.length})
        </button>
        <button
          onClick={() => {
            setActiveMainTab("approvals");
            fetchApprovals();
          }}
          className={cn(
            "px-4 py-2 rounded-[var(--radius-sm)] text-sm font-heading font-600 transition-all flex items-center gap-2",
            activeMainTab === "approvals"
              ? "bg-[var(--color-primary)] text-white shadow-sm"
              : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] hover:bg-[var(--color-surface)]"
          )}
        >
          Pending Approvals
          {pendingApprovals.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#DC2626] text-white">
              {pendingApprovals.length}
            </span>
          )}
        </button>
      </div>

      {activeMainTab === "enrolled" ? (
        <>
          {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-4">
        <div className="w-full sm:w-64">
          <Input
            placeholder="Search name, phone, admission no…"
            icon={<PiMagnifyingGlass size={15} />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-44">
          <CustomSelect
            value={filterStatus}
            onChange={setFilterStatus}
            options={STATUS_FILTER_OPTIONS}
          />
        </div>
        <span className="sm:ml-auto font-mono text-xs text-[var(--color-ink-muted)]">{students.length} students</span>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-6 h-6 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin" />
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="text-center py-20">
          <p className="text-sm text-[var(--color-danger)] mb-3">{error}</p>
          <Button variant="secondary" size="sm" onClick={fetchStudents}>Retry</Button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && students.length === 0 && (
        <div className="text-center py-20">
          <div className="w-14 h-14 bg-[var(--color-canvas)] rounded-full flex items-center justify-center mx-auto mb-4">
            <PiUserPlus size={24} className="text-[var(--color-ink-muted)]" />
          </div>
          <p className="font-heading font-600 text-[var(--color-ink-secondary)] mb-1">
            {search || filterStatus !== "all" ? "No students match your filters." : "No students enrolled yet."}
          </p>
          {!search && filterStatus === "all" && (
            <p className="text-sm text-[var(--color-ink-muted)] mb-4">
              Use &quot;Enroll Student&quot; to add your first student.
            </p>
          )}
        </div>
      )}

      {/* Desktop Table */}
      {!loading && !error && students.length > 0 && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden hidden md:block">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Admission No.</th>
                <th>Stream / Board</th>
                <th>Status</th>
                <th>Source</th>
                <th>Admission Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, i) => (
                <motion.tr
                  key={s.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.15, delay: i * 0.03 }}
                >
                  <td>
                    <div className="flex items-center gap-2.5">
                      <img src={getStudentPhoto(s) || getAvatarUrl(s.fullName)} alt={s.fullName}
                        className="w-8 h-8 rounded-full flex-shrink-0 object-cover bg-[var(--color-canvas)]" />
                      <div>
                        <p className="font-body font-500 text-sm text-[var(--color-ink)]">{s.fullName}</p>
                        <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{s.phone}</p>
                      </div>
                    </div>
                  </td>
                  <td><span className="font-mono text-xs text-[var(--color-ink-secondary)]">{s.admissionNumber}</span></td>
                  <td>
                    <p className="text-sm text-[var(--color-ink)]">{s.stream || "—"}</p>
                    <p className="text-[11px] text-[var(--color-ink-muted)]">{s.board || "—"}</p>
                  </td>
                  <td>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-500" style={{ color: STATUS_COLOR[s.status] || "var(--color-ink-muted)" }}>
                      <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: STATUS_COLOR[s.status] || "var(--color-ink-muted)" }} />
                      {STATUS_LABEL[s.status] || s.status}
                    </span>
                  </td>
                  <td>
                    {s.source ? (
                      <span className="badge badge-neutral text-[11px]">{SOURCE_LABEL[s.source] || s.source}</span>
                    ) : <span className="text-[11px] text-[var(--color-ink-muted)]">—</span>}
                  </td>
                  <td>
                    <span className="font-mono text-xs text-[var(--color-ink-secondary)]">
                      {s.admissionDate ? new Date(s.admissionDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      {canUseWhatsApp ? (
                        <a href={`https://wa.me/91${s.phone}`} target="_blank" rel="noreferrer"
                          className="w-7 h-7 flex items-center justify-center rounded bg-[#25D366] text-white opacity-70 hover:opacity-100 transition-opacity">
                          <PiWhatsappLogo size={13} />
                        </a>
                      ) : (
                        <button
                          onClick={() => setUpgradeModal({ open: true, title: "WhatsApp Alerts — Growth Feature", message: "1-Click WhatsApp parent alerts Growth plan (₹70/mo) aur usse upar mein available hain. Upgrade karein aur absent ya fee alerts turant bhejein.", recommendedPlan: "growth" })}
                          className="w-7 h-7 flex items-center justify-center rounded bg-[#E2E8F0] text-[#94A3B8] transition-opacity hover:bg-[#CBD5E1]"
                          title="WhatsApp — Growth Plan Feature"
                        >
                          <PiLockKey size={12} />
                        </button>
                      )}
                      <Link href={`/students/${s.id}`}
                        className="w-7 h-7 flex items-center justify-center rounded border border-[var(--color-hairline)] text-[var(--color-ink-secondary)] hover:border-[var(--color-hairline-strong)] transition-colors">
                        <PiArrowRight size={13} />
                      </Link>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Mobile Cards */}
      {!loading && !error && students.length > 0 && (
        <div className="md:hidden space-y-2">
          {students.map((s, i) => (
            <motion.div key={s.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, delay: i * 0.02 }}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-3">
              <div className="flex items-center gap-3">
                <img src={getStudentPhoto(s) || getAvatarUrl(s.fullName)} alt={s.fullName}
                  className="w-10 h-10 rounded-full flex-shrink-0 object-cover bg-[var(--color-canvas)]" />
                <div className="flex-1 min-w-0">
                  <p className="font-body font-500 text-sm text-[var(--color-ink)]">{s.fullName}</p>
                  <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{s.admissionNumber} · {s.stream || "—"}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {canUseWhatsApp ? (
                    <a href={`https://wa.me/91${s.phone}`} target="_blank" rel="noreferrer"
                      className="w-7 h-7 flex items-center justify-center rounded bg-[#25D366] text-white opacity-80 hover:opacity-100">
                      <PiWhatsappLogo size={13} />
                    </a>
                  ) : (
                    <button
                      onClick={() => setUpgradeModal({ open: true, title: "WhatsApp Alerts — Growth Feature", message: "1-Click WhatsApp parent alerts Growth plan (₹70/mo) aur usse upar mein available hain. Upgrade karein aur absent ya fee alerts turant bhejein.", recommendedPlan: "growth" })}
                      className="w-7 h-7 flex items-center justify-center rounded bg-[#E2E8F0] text-[#94A3B8] hover:bg-[#CBD5E1]"
                      title="WhatsApp — Growth Plan Feature"
                    >
                      <PiLockKey size={12} />
                    </button>
                  )}
                  <Link href={`/students/${s.id}`}
                    className="w-7 h-7 flex items-center justify-center rounded border border-[var(--color-hairline)] text-[var(--color-ink-secondary)] hover:border-[var(--color-hairline-strong)]">
                    <PiArrowRight size={13} />
                  </Link>
                </div>
              </div>
              <div className="flex items-center gap-3 mt-2 pt-2 border-t border-[var(--color-hairline)] flex-wrap">
                <span className="font-mono text-xs font-500 flex items-center gap-1" style={{ color: STATUS_COLOR[s.status] || "var(--color-ink-muted)" }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: STATUS_COLOR[s.status] }} />
                  {STATUS_LABEL[s.status] || s.status}
                </span>
                {s.source && <span className="badge badge-neutral text-[11px]">{SOURCE_LABEL[s.source] || s.source}</span>}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </>
  ) : (
    /* ── Pending Approvals Tab View ── */
    <div className="space-y-4">
      <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-[var(--radius-md)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-heading font-600 text-sm text-[#1E40AF]">Online Registration Requests</h3>
          <p className="text-xs text-[#3B82F6] mt-0.5">
            Students who applied online for admission to your coaching. Review and accept or reject their enrollment.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={fetchApprovals} icon={<PiSpinner size={14} className={loadingApprovals ? "animate-spin" : ""} />}>
          Refresh Requests
        </Button>
      </div>

      {loadingApprovals && (
        <div className="flex items-center justify-center py-20">
          <PiSpinner size={24} className="animate-spin text-[var(--color-primary)]" />
        </div>
      )}

      {!loadingApprovals && pendingApprovals.length === 0 && (
        <div className="text-center py-20 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)]">
          <div className="w-14 h-14 bg-[var(--color-canvas)] rounded-full flex items-center justify-center mx-auto mb-3">
            <PiCheckCircle size={28} className="text-[var(--color-success)]" />
          </div>
          <p className="font-heading font-600 text-sm text-[var(--color-ink)]">All clear! No pending registration requests.</p>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 max-w-md mx-auto">
            When a student registers through the Student Admission portal on your login page, their application will appear here for one-click approval.
          </p>
        </div>
      )}

      {!loadingApprovals && pendingApprovals.length > 0 && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Request ID</th>
                  <th>Requested Batch</th>
                  <th>Guardian</th>
                  <th>Applied Date</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pendingApprovals.map((req) => (
                  <tr key={req.id} className="border-b border-[var(--color-hairline)] hover:bg-[var(--color-canvas)]">
                    <td>
                      <div>
                        <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{req.fullName}</p>
                        <p className="font-mono text-xs text-[var(--color-ink-muted)]">{req.phone}</p>
                        {req.email && <p className="text-xs text-[var(--color-ink-muted)]">{req.email}</p>}
                      </div>
                    </td>
                    <td>
                      <span className="font-mono text-xs font-600 px-2 py-1 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                        {req.requestId}
                      </span>
                    </td>
                    <td>
                      {req.requestedBatch ? (
                        <span className="badge badge-info text-xs">
                          {req.requestedBatch.name} {req.requestedBatch.subject ? `• ${req.requestedBatch.subject}` : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)] italic">Not specified</span>
                      )}
                    </td>
                    <td>
                      {req.guardianName ? (
                        <div>
                          <p className="text-xs font-medium text-[var(--color-ink)]">{req.guardianName} ({req.guardianRelation || "Guardian"})</p>
                          {req.guardianPhone && <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">{req.guardianPhone}</p>}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                      )}
                    </td>
                    <td>
                      <span className="text-xs text-[var(--color-ink-muted)]">
                        {new Date(req.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                      </span>
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          className="!bg-[#15803D] hover:!bg-[#166534] text-white"
                          icon={<PiCheckCircle size={14} />}
                          onClick={() => {
                            setSelectedApproval(req);
                            setApprovalAction("approve");
                            setApprovalBatchId(req.requestedBatch?.id || "");
                            setApprovalAdmNumber("");
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          icon={<PiXCircle size={14} />}
                          onClick={() => {
                            setSelectedApproval(req);
                            setApprovalAction("reject");
                            setRejectionReason("");
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )}

  {/* Approval / Rejection Confirmation Modal */}
  <AnimatePresence>
    {selectedApproval && (
      <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-md bg-[var(--color-surface)] rounded-[16px] shadow-[var(--shadow-modal)] border border-[var(--color-hairline)] overflow-hidden"
        >
          <div className="p-5 border-b border-[var(--color-hairline)] flex items-center justify-between">
            <h3 className="font-heading font-700 text-base text-[var(--color-ink)] flex items-center gap-2">
              {approvalAction === "approve" ? (
                <>
                  <PiCheckCircle className="text-[var(--color-success)]" size={20} /> Approve Student Admission
                </>
              ) : (
                <>
                  <PiXCircle className="text-[var(--color-danger)]" size={20} /> Reject Registration Request
                </>
              )}
            </h3>
            <button onClick={() => setSelectedApproval(null)} className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors">
              <PiX size={18} />
            </button>
          </div>

          <div className="p-5 space-y-4 text-sm">
            <div className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-3">
              <p className="font-semibold text-[var(--color-ink)]">{selectedApproval.fullName}</p>
              <p className="text-xs text-[var(--color-ink-secondary)] font-mono mt-0.5">{selectedApproval.phone} • {selectedApproval.email}</p>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1">Application ID: <span className="font-mono font-bold">{selectedApproval.requestId}</span></p>
            </div>

            {approvalAction === "approve" ? (
              <>
                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Admission Number (Leave blank to auto-generate)
                  </label>
                  <Input
                    placeholder="e.g. ADM-0015 (Auto)"
                    value={approvalAdmNumber}
                    onChange={(e) => setApprovalAdmNumber(e.target.value)}
                  />
                </div>

                <div>
                  <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                    Assign Batch
                  </label>
                  <select
                    value={approvalBatchId}
                    onChange={(e) => setApprovalBatchId(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-primary)] focus:shadow-[0_0_0_3px_var(--color-primary-light)] transition-all"
                  >
                    <option value="">-- No Batch (Assign Later) --</option>
                    {availableBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.course})
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
                  Approving will activate the student profile, assign an official admission number, and enable them to log in to the Student Portal.
                </p>
              </>
            ) : (
              <div>
                <label className="font-heading text-[11px] font-600 uppercase tracking-widest text-[var(--color-ink-secondary)] block mb-1.5">
                  Rejection Reason (Optional)
                </label>
                <textarea
                  placeholder="e.g. Seats full / Course not available"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full h-20 p-3 text-sm bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-primary)] focus:shadow-[0_0_0_3px_var(--color-primary-light)] resize-none transition-all"
                />
              </div>
            )}
          </div>

          <div className="p-4 bg-[var(--color-canvas)] border-t border-[var(--color-hairline)] flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSelectedApproval(null)} disabled={processingApproval}>
              Cancel
            </Button>
            <Button
              variant={approvalAction === "approve" ? "primary" : "danger"}
              size="sm"
              className={approvalAction === "approve" ? "!bg-[var(--color-success)] hover:!bg-[#28A745] text-white" : ""}
              onClick={handleApprovalSubmit}
              disabled={processingApproval}
              icon={processingApproval ? <PiSpinner size={14} className="animate-spin" /> : undefined}
            >
              {processingApproval ? "Processing…" : approvalAction === "approve" ? "Confirm & Activate" : "Confirm Rejection"}
            </Button>
          </div>
        </motion.div>
      </div>
    )}
  </AnimatePresence>

  {/* Ultra-Luxury Multi-Step Enroll Student Modal */}
      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[rgba(15,18,25,0.65)] backdrop-blur-[6px]">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0" onClick={() => setShowForm(false)} />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="relative z-10 w-full max-w-[720px] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[20px] shadow-[var(--shadow-modal)] overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* Header - clean professional */}
              <div className="px-6 py-4 border-b border-[var(--color-hairline)] flex items-center justify-between bg-[var(--color-surface)]">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--color-ink)] tracking-tight flex items-center gap-2">
                    <PiUserPlus size={16} className="text-[var(--color-ink-muted)]" />
                    Enroll New Student
                  </h3>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                    Add student, assign batch and fee plan
                  </p>
                </div>
                <button
                  onClick={() => setShowForm(false)}
                  className="w-8 h-8 rounded-[var(--radius-sm)] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-canvas)] border border-transparent transition-all"
                >
                  <PiX size={16} />
                </button>
              </div>

              {/* Progress Stepper - minimal */}
              <div className="flex items-center gap-1 px-6 py-3 border-b border-[var(--color-hairline)] bg-[var(--color-canvas)]">
                {[
                  { step: 1 as const, label: "Personal" },
                  { step: 2 as const, label: "Academic" },
                  { step: 3 as const, label: "Fees & Docs" },
                ].map((s, idx) => {
                  const isCurrent = activeStep === s.step;
                  const isDone = activeStep > s.step;
                  return (
                    <div key={s.step} className="flex items-center gap-2 flex-1">
                      <button
                        type="button"
                        onClick={() => setActiveStep(s.step)}
                        className={`flex items-center gap-2 text-xs font-medium transition-colors ${
                          isCurrent ? "text-[var(--color-ink)]" : isDone ? "text-[var(--color-success)]" : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink-secondary)]"
                        }`}
                      >
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold border transition-all ${
                          isCurrent ? "bg-[var(--color-primary)] text-white border-[var(--color-primary)]" : isDone ? "bg-[var(--color-success-light)] text-[var(--color-success)] border-[var(--color-success)]" : "bg-[var(--color-surface)] text-[var(--color-ink-muted)] border-[var(--color-hairline-strong)]"
                        }`}>
                          {isDone ? <PiCheck size={12} /> : s.step}
                        </span>
                        <span className="hidden sm:inline">{s.label}</span>
                      </button>
                      {idx < 2 && <div className={`flex-1 h-px mx-2 ${isDone ? "bg-[var(--color-success)]" : "bg-[var(--color-hairline)]"}`} />}
                    </div>
                  );
                })}
              </div>

              {/* Form Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {formError && (
                  <div className="bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.25)] rounded-xl px-4 py-3 flex items-center gap-2.5 text-[var(--color-danger)] text-xs font-heading font-600">
                    <PiX size={15} /> {formError}
                  </div>
                )}

                {/* ── STEP 1: Personal Profile ─────────────────────────────── */}
                {activeStep === 1 && (
                  <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          First Name *
                        </label>
                        <Input
                          placeholder="e.g. Aryan"
                          value={formData.firstName}
                          onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Last Name *
                        </label>
                        <Input
                          placeholder="e.g. Verma"
                          value={formData.lastName}
                          onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Student Mobile Number *
                        </label>
                        <Input
                          type="tel"
                          placeholder="10-digit mobile number"
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        />
                        {phoneChecking && (
                          <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 flex items-center gap-1">
                            <span className="w-3 h-3 border-2 border-[var(--color-hairline)] border-t-[var(--color-gold-text)] rounded-full animate-spin inline-block" />
                            Checking...
                          </p>
                        )}
                        {!phoneChecking && phoneDuplicate?.exists && (
                          <p className="text-[11px] font-600 text-[var(--color-danger)] mt-1 flex items-center gap-1">
                            <PiWarning size={12} /> Already exists: {phoneDuplicate.student?.fullName} ({phoneDuplicate.student?.admissionNumber}) — use different phone.
                          </p>
                        )}
                        {!phoneChecking && phoneDuplicate && !phoneDuplicate.exists && formData.phone.trim().length >= 10 && (
                          <p className="text-[11px] font-600 text-[var(--color-success)] mt-1 flex items-center gap-1">
                            <PiCheck size={12} /> Phone available
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Email Address
                        </label>
                        <Input
                          type="email"
                          placeholder="student@example.com"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Gender
                        </label>
                        <CustomSelect
                          value={formData.gender}
                          onChange={(val) => setFormData({ ...formData, gender: val })}
                          options={GENDER_OPTIONS}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Date of Birth
                        </label>
                        <Input
                          type="date"
                          value={formData.dateOfBirth}
                          onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Lead Source
                        </label>
                        <CustomSelect
                          value={formData.source}
                          onChange={(val) => setFormData({ ...formData, source: val })}
                          options={SOURCE_OPTIONS}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                        Residential Address & City
                      </label>
                      <Input
                        placeholder="House / Flat no, Street, Landmark, City & Pincode"
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      />
                    </div>

                    {/* Student Photo Upload - clean */}
                    <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-canvas)] border border-[var(--color-hairline)]">
                      <div className="flex items-center gap-2 mb-3">
                        <PiCamera size={14} className="text-[var(--color-ink-muted)]" />
                        <span className="text-xs font-medium text-[var(--color-ink)]">Student Photo</span>
                        <span className="text-[11px] text-[var(--color-ink-muted)] ml-1">JPG or PNG — max 2MB</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-[var(--radius-md)] border-2 border-dashed border-[var(--color-hairline)] bg-[var(--color-surface)] flex items-center justify-center overflow-hidden flex-shrink-0">
                          {studentPhotoPreview ? (
                            <img src={studentPhotoPreview} alt="Preview" className="w-full h-full object-cover rounded-[var(--radius-md)]" />
                          ) : (
                            <PiCamera size={22} className="text-[var(--color-ink-muted)]" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-2 cursor-pointer w-fit px-4 py-2 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-surface)] hover:border-[var(--color-hairline-strong)] hover:bg-[var(--color-surface-hover)] transition-all text-xs font-medium text-[var(--color-ink)]">
                              <PiUploadSimple size={14} />
                              {studentPhoto ? "Change Photo" : "Upload Photo"}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0] || null;
                                  setStudentPhoto(file);
                                  if (file) {
                                    const dataUrl = await fileToDataUrl(file);
                                    setStudentPhotoPreview(dataUrl);
                                    setFormData((prev) => ({ ...prev, photoUrl: dataUrl }));
                                  } else {
                                    setStudentPhotoPreview(null);
                                    setFormData((prev) => ({ ...prev, photoUrl: "" }));
                                  }
                                }}
                              />
                            </label>
                            {studentPhoto && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStudentPhoto(null);
                                  setStudentPhotoPreview(null);
                                  setFormData((prev) => ({ ...prev, photoUrl: "" }));
                                }}
                                className="px-3 py-2 rounded-xl border border-[rgba(179,67,45,0.25)] bg-[rgba(179,67,45,0.06)] text-[var(--color-danger)] hover:bg-[rgba(179,67,45,0.12)] text-xs font-heading font-600 transition-all"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          {studentPhoto && (
                            <p className="text-[10px] text-[var(--color-success)] mt-1.5 font-body truncate">{studentPhoto.name}</p>
                          )}
                          {!studentPhoto && (
                            <p className="text-[10px] text-[var(--color-ink-muted)] mt-1.5 font-body">No photo uploaded yet</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ── STEP 2: Academic & Batch Mapping ─────────────────────── */}
                {activeStep === 2 && (
                  <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Target Course / Exam Goal *
                        </label>
                        <CustomSelect
                          value={formData.stream}
                          onChange={(val) => setFormData({ ...formData, stream: val })}
                          options={TARGET_EXAM_OPTIONS}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Education Board / School
                        </label>
                        <Input
                          placeholder="e.g. CBSE, ICSE, State Board"
                          value={formData.board}
                          onChange={(e) => setFormData({ ...formData, board: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Batch Allocation - clean */}
                    <div className="p-4 rounded-xl bg-[var(--color-canvas)] border border-[var(--color-hairline)] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <PiBuildings size={14} className="text-[var(--color-ink-muted)]" />
                          <span className="text-xs font-semibold text-[var(--color-ink)]">
                            Batch Assignment <span className="font-normal text-[var(--color-ink-muted)]">(optional)</span>
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[var(--color-ink-muted)]">
                          {availableBatches.length} active batches
                        </span>
                      </div>

                      <CustomSelect
                        value={formData.batchId}
                        onChange={(val) => setFormData({ ...formData, batchId: val })}
                        options={[
                          { value: "", label: "-- No initial batch (Assign later) --" },
                          ...availableBatches.map((b) => ({
                            value: b.id,
                            label: `${b.name} · ${b.course}${b.timing ? ` (${b.timing})` : ""}`,
                          })),
                        ]}
                      />
                      <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed">
                        Selecting a batch adds this student to attendance rosters, test assignments, and timetables instantly.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Admission Date
                        </label>
                        <Input
                          type="date"
                          value={formData.admissionDate}
                          onChange={(e) => setFormData({ ...formData, admissionDate: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Custom Roll / Admission No (Optional)
                        </label>
                        <Input
                          placeholder="Auto-generated if left blank"
                          value={formData.admissionNumber}
                          onChange={(e) => setFormData({ ...formData, admissionNumber: e.target.value })}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* ── STEP 3: Guardians & Financial Setup ──────────────────── */}
                {activeStep === 3 && (
                  <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                    {/* Guardian Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Parent / Guardian Name
                        </label>
                        <Input
                          placeholder="Father / Mother name"
                          value={formData.guardianName}
                          onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Parent Contact No
                        </label>
                        <Input
                          type="tel"
                          placeholder="For SMS & WhatsApp alerts"
                          value={formData.guardianPhone}
                          onChange={(e) => setFormData({ ...formData, guardianPhone: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                          Relation
                        </label>
                        <Input
                          placeholder="e.g. Father, Mother"
                          value={formData.guardianRelation}
                          onChange={(e) => setFormData({ ...formData, guardianRelation: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Fee Structure - clean */}
                    <div className="p-4 rounded-xl bg-white border border-[var(--color-hairline)] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <PiCurrencyInr size={15} className="text-[var(--color-ink-muted)]" />
                          <span className="text-xs font-semibold text-[var(--color-ink)]">
                            Fee Structure <span className="font-normal text-[var(--color-ink-muted)]">(optional)</span>
                          </span>
                        </div>
                        <span className="text-[10px] font-medium text-[var(--color-ink-secondary)] bg-[var(--color-canvas)] border border-[var(--color-hairline)] px-2 py-0.5 rounded-full">
                          Auto ledger
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                            Total Course Fee (₹)
                          </label>
                          <Input
                            type="number"
                            placeholder="e.g. 50000"
                            value={formData.feePlanAmount}
                            onChange={(e) => setFormData({ ...formData, feePlanAmount: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                            Scholarship / Discount (₹)
                          </label>
                          <Input
                            type="number"
                            placeholder="e.g. 5000"
                            value={formData.feeDiscount}
                            onChange={(e) => setFormData({ ...formData, feeDiscount: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                            Installments Count
                          </label>
                          <CustomSelect
                            value={String(formData.installmentsCount)}
                            onChange={(val) => setFormData({ ...formData, installmentsCount: Number(val) })}
                            options={INSTALLMENT_OPTIONS}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Compact Creative Installment Breakdown */}
                    {formData.feePlanAmount && Number(formData.feePlanAmount) > 0 && formData.installmentsCount > 1 && (() => {
                      const total = Math.max(0, Number(formData.feePlanAmount) - (Number(formData.feeDiscount) || 0));
                      const count = formData.installmentsCount;
                      const baseAmount = Math.floor(total / count);
                      const remainder = total - (baseAmount * count);
                      const baseDate = formData.admissionDate ? new Date(formData.admissionDate) : new Date();

                      return (
                        <div className="p-3 rounded-2xl bg-[rgba(31,111,84,0.04)] border border-[rgba(31,111,84,0.18)]">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-[var(--color-success)]" />
                              <span className="text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B]">
                                Payment Timeline ({count} Installments)
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="text-[var(--color-ink-muted)] text-[11px]">Net Payable:</span>
                              <span className="font-heading font-700 text-[var(--color-success)]">
                                ₹{total.toLocaleString("en-IN")}
                              </span>
                            </div>
                          </div>

                          <div className={`grid gap-2 ${count <= 3 ? "grid-cols-3" : count <= 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 md:grid-cols-6"}`}>
                            {Array.from({ length: count }).map((_, i) => {
                              const dueDate = new Date(baseDate);
                              dueDate.setMonth(dueDate.getMonth() + i);
                              const installmentAmount = i === count - 1 ? baseAmount + remainder : baseAmount;
                              const isFirst = i === 0;

                              return (
                                <div
                                  key={i}
                                  className={`p-2 rounded-xl border transition-all ${
                                    isFirst
                                      ? "bg-[rgba(182,134,60,0.06)] border-[rgba(182,134,60,0.25)]"
                                      : "bg-[var(--color-surface)] border-[var(--color-hairline)]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <span className={`text-[9px] font-heading font-700 px-1.5 py-0.2 rounded-full ${
                                      isFirst ? "bg-[var(--color-gold)] text-white" : "bg-[var(--color-canvas)] text-[var(--color-ink-muted)] border border-[var(--color-hairline)]"
                                    }`}>
                                      #{i + 1}
                                    </span>
                                    <span className="text-[9px] font-mono text-[var(--color-ink-muted)]">
                                      {isFirst ? "Admission" : `+${i * 30}d`}
                                    </span>
                                  </div>
                                  <p className="text-[10px] font-medium text-[var(--color-ink-secondary)] truncate">
                                    {dueDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                                  </p>
                                  <p className="text-xs font-heading font-700 text-[#0F172A] mt-0.5 font-mono">
                                    ₹{installmentAmount.toLocaleString("en-IN")}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Portal Credentials - clean */}
                    <div className="p-4 rounded-xl bg-white border border-[var(--color-hairline)] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <PiKey size={14} className="text-[var(--color-ink-muted)]" />
                          <span className="text-xs font-semibold text-[var(--color-ink)]">
                            Portal Access
                          </span>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-heading font-700 text-[#0F172A]">
                          <input
                            type="checkbox"
                            checked={formData.portalAccess}
                            onChange={(e) => setFormData({ ...formData, portalAccess: e.target.checked })}
                            className="w-4 h-4 rounded accent-[var(--color-gold)] cursor-pointer"
                          />
                          Create Student Login
                        </label>
                      </div>

                      {formData.portalAccess && (
                        <div className="space-y-3 pt-1">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                                Student Login Email *
                              </label>
                              <Input
                                type="email"
                                placeholder={formData.email || "student@example.com"}
                                value={formData.portalEmail || formData.email}
                                onChange={(e) => setFormData({ ...formData, portalEmail: e.target.value })}
                              />
                              <p className="text-[10px] text-[var(--color-ink-muted)] mt-1">Student will use this email to log in</p>
                            </div>

                            <div>
                              <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1">
                                Login Password *
                              </label>
                              <div className="relative">
                                <Input
                                  type={showPortalPassword ? "text" : "password"}
                                  placeholder="Default: Student@123"
                                  value={formData.portalPassword}
                                  onChange={(e) => setFormData({ ...formData, portalPassword: e.target.value })}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPortalPassword(!showPortalPassword)}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                                >
                                  {showPortalPassword ? <PiEyeSlash size={14} /> : <PiEye size={14} />}
                                </button>
                              </div>
                              <p className="text-[10px] text-[var(--color-ink-muted)] mt-1">Student can change this after logging in</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white border border-[rgba(182,134,60,0.2)] text-[11px] text-[var(--color-ink-secondary)]">
                            <PiCheck size={14} className="text-[var(--color-success)] shrink-0" />
                            <span>Student can open <strong>/login</strong> or <strong>/portal</strong> to view timetables, tests, attendance & fee receipts.</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* ── Document Uploads Section - Professional ── */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--color-ink)]">Identity & Academic Documents</span>
                        <span className="text-[11px] font-mono text-[var(--color-ink-muted)]">
                          {uploadedDocs.length} file{uploadedDocs.length !== 1 ? "s" : ""}
                        </span>
                      </div>

                      {/* Student Aadhaar */}
                      {(() => {
                        const studentDocItem = uploadedDocs.find((d) => d.type === "aadhaar_student");
                        return (
                          <div className={`flex items-center gap-3 p-3 rounded-lg border bg-white transition-colors ${studentDocItem ? "border-[var(--color-hairline)]" : "border-[var(--color-hairline)] border-dashed hover:border-[var(--color-hairline-strong)] hover:bg-[var(--color-canvas)]"}`}>
                            <div className="w-9 h-9 rounded-md bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center shrink-0">
                              <PiIdentificationCard size={16} className="text-[var(--color-ink-secondary)]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-[var(--color-ink)]">Student Aadhaar</p>
                              {studentDocItem ? (
                                <p className="text-[11px] text-emerald-600 font-mono truncate">
                                  {studentDocItem.fileName} · {studentDocItem.fileSize}
                                </p>
                              ) : (
                                <p className="text-[11px] text-[var(--color-ink-muted)]">JPG, PNG or PDF — max 5MB</p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--color-hairline)] bg-white text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-canvas)] hover:border-[var(--color-hairline-strong)] cursor-pointer transition-colors">
                                <PiUploadSimple size={12} />
                                {studentDocItem ? "Change" : "Upload"}
                                <input
                                  type="file"
                                  accept="image/*,.pdf"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const f = e.target.files?.[0];
                                    if (!f) return;
                                    setStudentAadhaarFile(f);
                                    const dataUrl = await fileToDataUrl(f, 800, 0.85);
                                    const sizeKb = Math.round(f.size / 1024) + " KB";
                                    setUploadedDocs((prev) => [
                                      ...prev.filter((d) => d.type !== "aadhaar_student"),
                                      { id: "doc_student_" + Date.now(), name: "Student Aadhaar", type: "aadhaar_student", fileUrl: dataUrl, fileSize: sizeKb, fileName: f.name },
                                    ]);
                                  }}
                                />
                              </label>
                              {studentDocItem && (
                                <button type="button" onClick={() => { setStudentAadhaarFile(null); setUploadedDocs((prev) => prev.filter((d) => d.type !== "aadhaar_student")); }} className="p-1.5 rounded-md text-[var(--color-ink-muted)] hover:text-red-600 hover:bg-red-50 transition-colors" title="Remove">
                                  <PiX size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Guardian Aadhaar */}
                      {(() => {
                        const guardianDocItem = uploadedDocs.find((d) => d.type === "aadhaar_guardian");
                        return (
                          <div className={`flex items-center gap-3 p-3 rounded-lg border bg-white transition-colors ${guardianDocItem ? "border-[var(--color-hairline)]" : "border-[var(--color-hairline)] border-dashed hover:border-[var(--color-hairline-strong)] hover:bg-[var(--color-canvas)]"}`}>
                            <div className="w-9 h-9 rounded-md bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center shrink-0">
                              <PiIdentificationCard size={16} className="text-[var(--color-ink-secondary)]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-[var(--color-ink)]">Guardian Aadhaar</p>
                              {guardianDocItem ? (
                                <p className="text-[11px] text-emerald-600 font-mono truncate">
                                  {guardianDocItem.fileName} · {guardianDocItem.fileSize}
                                </p>
                              ) : (
                                <p className="text-[11px] text-[var(--color-ink-muted)]">Parent/guardian ID for verification</p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--color-hairline)] bg-white text-xs font-medium text-[var(--color-ink-secondary)] hover:bg-[var(--color-canvas)] hover:border-[var(--color-hairline-strong)] cursor-pointer transition-colors">
                                <PiUploadSimple size={12} />
                                {guardianDocItem ? "Change" : "Upload"}
                                <input type="file" accept="image/*,.pdf" className="hidden" onChange={async (e) => {
                                    const f = e.target.files?.[0]; if (!f) return;
                                    setGuardianAadhaarFile(f);
                                    const dataUrl = await fileToDataUrl(f, 800, 0.85);
                                    const sizeKb = Math.round(f.size / 1024) + " KB";
                                    setUploadedDocs((prev) => [...prev.filter((d) => d.type !== "aadhaar_guardian"), { id: "doc_guardian_" + Date.now(), name: "Guardian Aadhaar", type: "aadhaar_guardian", fileUrl: dataUrl, fileSize: sizeKb, fileName: f.name }]);
                                  }} />
                              </label>
                              {guardianDocItem && (
                                <button type="button" onClick={() => { setGuardianAadhaarFile(null); setUploadedDocs((prev) => prev.filter((d) => d.type !== "aadhaar_guardian")); }} className="p-1.5 rounded-md text-[var(--color-ink-muted)] hover:text-red-600 hover:bg-red-50 transition-colors" title="Remove">
                                  <PiX size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Other docs */}
                      {uploadedDocs.filter((d) => d.type !== "aadhaar_student" && d.type !== "aadhaar_guardian").map((doc) => (
                        <div key={doc.id} className="flex items-center gap-3 p-3 rounded-lg border border-[var(--color-hairline)] bg-white">
                          <div className="w-9 h-9 rounded-md bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center shrink-0">
                            <PiFileText size={16} className="text-[var(--color-ink-secondary)]" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-[var(--color-ink)] truncate">{doc.name}</p>
                            <p className="text-[11px] text-[var(--color-ink-muted)] font-mono truncate">{doc.fileName} · {doc.fileSize}</p>
                          </div>
                          <button type="button" onClick={() => setUploadedDocs((prev) => prev.filter((d) => d.id !== doc.id))} className="p-1.5 rounded-md text-[var(--color-ink-muted)] hover:text-red-600 hover:bg-red-50 transition-colors" title="Remove">
                            <PiX size={14} />
                          </button>
                        </div>
                      ))}

                      <label className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg border border-dashed border-[var(--color-hairline-strong)] bg-white text-xs font-medium text-[var(--color-ink-secondary)] hover:border-[var(--color-ink-muted)] hover:bg-[var(--color-canvas)] cursor-pointer transition-colors">
                        <PiPlus size={13} />
                        Add marksheet or other document
                        <input type="file" accept="image/*,.pdf" className="hidden" onChange={async (e) => {
                              const f = e.target.files?.[0]; if (!f) return;
                              setMarksheetFile(f);
                              const dataUrl = await fileToDataUrl(f, 800, 0.85);
                              const sizeKb = Math.round(f.size / 1024) + " KB";
                              const defaultName = f.name.replace(/\.[^/.]+$/, "");
                              setUploadedDocs((prev) => [...prev, { id: "doc_other_" + Date.now(), name: defaultName || "Document", type: "marksheet", fileUrl: dataUrl, fileSize: sizeKb, fileName: f.name }]);
                            }} />
                      </label>
                    </div>

                    <div>
                      <label className="block text-[11px] font-heading font-700 uppercase tracking-wider text-[#1E293B] mb-1.5">
                        Internal Admission Notes / Documents Submitted
                      </label>
                      <textarea
                        value={formData.notes}
                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                        rows={2}
                        placeholder="Marksheet submitted, special requests, counselor comments..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-hairline)] bg-[var(--color-canvas)] text-sm font-body text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-gold)] resize-none"
                      />
                    </div>
                  </motion.div>
                )}

              </div>{/* end scrollable content */}

              {/* Footer */}
              <div className="px-6 py-4 border-t border-[var(--color-hairline)] flex items-center justify-between bg-[var(--color-canvas)]">
                  <div>
                    {activeStep > 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveStep((prev) => (prev - 1) as 1 | 2)}
                        className="px-4 py-2 rounded-xl text-xs font-heading font-600 text-[var(--color-ink-secondary)] hover:bg-[var(--color-canvas)] transition-all"
                      >
                        ← Previous Step
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="px-4 py-2 rounded-xl text-xs font-heading font-600 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-all"
                    >
                      Cancel
                    </button>

                    {activeStep < 3 ? (
                      <button
                        type="button"
                        disabled={!!(activeStep === 1 && phoneDuplicate?.exists)}
                        onClick={() => {
                          if (activeStep === 1 && (!formData.firstName.trim() || !formData.lastName.trim() || !formData.phone.trim())) {
                            setFormError("Please fill First Name, Last Name, and Mobile Number before proceeding.");
                            return;
                          }
                          if (activeStep === 1 && phoneDuplicate?.exists) {
                            setFormError(`Phone ${formData.phone} already exists for ${phoneDuplicate.student?.fullName} (${phoneDuplicate.student?.admissionNumber}). Use a different phone number.`);
                            return;
                          }
                          if (activeStep === 1 && phoneChecking) {
                            setFormError("Please wait, checking phone number...");
                            return;
                          }
                          setFormError(null);
                          setActiveStep((prev) => (prev + 1) as 2 | 3);
                        }}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-medium text-white bg-[var(--color-ink)] hover:bg-[var(--color-ink-secondary)] active:bg-[var(--color-ink)] transition-colors"
                      >
                        Continue →
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCreate}
                        disabled={formSaving}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-xs font-medium text-white bg-[var(--color-ink)] hover:bg-[var(--color-ink-secondary)] active:bg-[var(--color-ink)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {formSaving ? (
                          <>
                            <PiSpinner className="animate-spin" size={14} />
                            Enrolling Student…
                          </>
                        ) : (
                          <>
                            <PiCheck size={14} />
                            Complete Enrollment
                          </>
                        )}
                      </button>
                    )}
                  </div>
              </div>{/* end footer */}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
