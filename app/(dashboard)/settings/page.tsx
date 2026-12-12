"use client";
import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { PiFloppyDisk, PiWhatsappLogo, PiKey,
  PiCrown, PiBuildingOffice, PiHeadset, PiChalkboardTeacher, PiCalculator,
  PiEye, PiPencilSimple, PiCheckCircle, PiXCircle, PiCaretDown, PiCaretUp,
  PiInfo, PiSpinner, PiUserPlus, PiX, PiEnvelope, PiUsers,
  PiShieldCheck, PiLock, PiUploadSimple, PiBuildings,
} from "react-icons/pi";
import { BillingSubscriptionPanel } from "@/components/billing/BillingSubscriptionPanel";
import { WhatsAppConnectPanel } from "@/components/settings/WhatsAppConnectPanel";

const TABS = ["Institute", "Branches", "Roles & Permissions", "Integrations", "Billing"];

// ─── Module definitions ────────────────────────────────────────────────────

interface ModuleAccess { view: boolean; edit: boolean; delete: boolean; }

const ALL_MODULES = [
  { id: "Dashboard",       emoji: "📊", desc: "Overview, KPIs, analytics" },
  { id: "Leads",           emoji: "👥", desc: "Enquiries, Kanban, conversions" },
  { id: "Students",        emoji: "🎓", desc: "Profiles, documents, history" },
  { id: "Batches",         emoji: "📅", desc: "Batches, timetable, roster" },
  { id: "Fees",            emoji: "💰", desc: "Collection, ledger, defaulters" },
  { id: "Attendance",      emoji: "✅", desc: "Daily marking, reports" },
  { id: "Tests",           emoji: "📝", desc: "Exams, marks, results" },
  { id: "Study Materials", emoji: "📚", desc: "PDFs, PPTs, videos, notes" },
  { id: "Faculty",         emoji: "👨‍🏫", desc: "Staff profiles, schedule" },
  { id: "Communication",   emoji: "💬", desc: "WhatsApp, templates, broadcasts" },
  { id: "Reports",         emoji: "📈", desc: "Revenue, performance analytics" },
  { id: "Settings",        emoji: "⚙️", desc: "Roles, integrations, branding" },
];

function makeAccess(mods: string[], editable: string[] = [], deletable: string[] = []): Record<string, ModuleAccess> {
  const result: Record<string, ModuleAccess> = {};
  ALL_MODULES.forEach(({ id }) => {
    result[id] = {
      view:   mods.includes(id),
      edit:   editable.includes(id),
      delete: deletable.includes(id),
    };
  });
  return result;
}

const ALL_MOD_IDS = ALL_MODULES.map((m) => m.id);

// ── Canonical roles — aligned with lib/server/roles.ts ────────────────────
interface CanonicalRoleConfig {
  id: string;
  label: string;
  tagline: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  borderColor: string;
  modules: Record<string, ModuleAccess>;
}

const CANONICAL_ROLE_CONFIGS: CanonicalRoleConfig[] = [
  {
    id: "institute_owner",
    label: "Owner",
    tagline: "Full access to everything — no restrictions",
    icon: <PiCrown size={18} />,
    color: "#92691F",
    bgColor: "rgba(182,134,60,0.08)",
    borderColor: "rgba(182,134,60,0.30)",
    modules: makeAccess(ALL_MOD_IDS, ALL_MOD_IDS, ALL_MOD_IDS),
  },
  {
    id: "admin",
    label: "Admin",
    tagline: "Full operational access — manages staff & all modules",
    icon: <PiBuildingOffice size={18} />,
    color: "#4C5C77",
    bgColor: "rgba(76,92,119,0.07)",
    borderColor: "rgba(76,92,119,0.25)",
    modules: makeAccess(
      ALL_MOD_IDS,
      ALL_MOD_IDS,
      ALL_MOD_IDS.filter((m) => m !== "Settings")
    ),
  },
  {
    id: "counselor",
    label: "Counselor",
    tagline: "Handles leads & student enquiries — read-only on others",
    icon: <PiHeadset size={18} />,
    color: "#1F6F54",
    bgColor: "rgba(31,111,84,0.07)",
    borderColor: "rgba(31,111,84,0.25)",
    modules: makeAccess(
      ["Dashboard", "Leads", "Students", "Batches"],
      ["Leads"],
      []
    ),
  },
  {
    id: "teacher",
    label: "Teacher",
    tagline: "Marks attendance, shares study material & enters test scores",
    icon: <PiChalkboardTeacher size={18} />,
    color: "#4A7C7C",
    bgColor: "rgba(74,124,124,0.07)",
    borderColor: "rgba(74,124,124,0.25)",
    modules: makeAccess(
      ["Dashboard", "Students", "Batches", "Attendance", "Tests", "Study Materials"],
      ["Attendance", "Tests", "Study Materials"],
      []
    ),
  },
  {
    id: "accountant",
    label: "Accountant",
    tagline: "Manages fee collection, receipts, and financial reports",
    icon: <PiCalculator size={18} />,
    color: "#B3432D",
    bgColor: "rgba(179,67,45,0.07)",
    borderColor: "rgba(179,67,45,0.25)",
    modules: makeAccess(
      ["Dashboard", "Students", "Fees", "Reports"],
      ["Fees"],
      []
    ),
  },
];


// ─── Staff member type from /api/faculty ─────────────────────────────────
interface FacultyMember {
  id: string;
  membershipId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
}

function getInitials(name: string): string {
  return name.trim().split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

// ─── Invite Staff Modal ───────────────────────────────────────────────────
interface InviteModalProps {
  open: boolean;
  defaultRole?: string;
  onClose: () => void;
  onSuccess: () => void;
}

function InviteStaffModal({ open, defaultRole, onClose, onSuccess }: InviteModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(defaultRole ?? "teacher");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(""); setEmail(""); setPassword(""); setError(null);
      setRole(defaultRole ?? "teacher");
    }
  }, [open, defaultRole]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/faculty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: name.trim(), email: email.trim(), role, tempPassword: password }),
      });
      const json = await res.json();
      if (res.ok && json.success !== false) {
        onSuccess();
        onClose();
      } else {
        setError(json?.error?.message ?? json?.error ?? "Failed to add staff member.");
      }
    } catch (err) {
      setError((err as Error).message || "Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  const invitableRoles = CANONICAL_ROLE_CONFIGS.filter((r) => r.id !== "institute_owner");

  return (
    <>
      <div className="fixed inset-0 z-50 bg-[rgba(20,23,31,0.45)] backdrop-blur-[2px]" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="w-full max-w-[440px] bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-2xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-hairline)]">
            <div>
              <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">Add Team Member</h3>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">They'll receive login credentials via email</p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-canvas)] hover:text-[var(--color-ink)] transition-colors"
            >
              <PiX size={16} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <Input
              label="Full Name"
              placeholder="e.g. Priya Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="Email Address"
              type="email"
              placeholder="e.g. priya@coaching.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            {/* Role selector */}
            <div>
              <label className="font-heading text-[10px] font-600 uppercase tracking-wide text-[var(--color-ink-muted)] block mb-1.5">
                Role
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {invitableRoles.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all",
                      role === r.id
                        ? "border-2 bg-opacity-80"
                        : "border border-[var(--color-hairline)] bg-[var(--color-canvas)] hover:border-[var(--color-hairline-strong)]"
                    )}
                    style={role === r.id ? {
                      borderColor: r.borderColor,
                      backgroundColor: r.bgColor,
                    } : {}}
                  >
                    <span style={{ color: role === r.id ? r.color : "var(--color-ink-muted)" }}>
                      {r.icon}
                    </span>
                    <span
                      className={cn("font-heading font-600 text-xs", role === r.id ? "" : "text-[var(--color-ink-secondary)]")}
                      style={role === r.id ? { color: r.color } : {}}
                    >
                      {r.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Temporary Password"
              type="password"
              placeholder="Min 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {error && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[rgba(179,67,45,0.08)] border border-[rgba(179,67,45,0.2)] text-[var(--color-danger)] text-sm font-heading font-600">
                <PiXCircle size={14} /> {error}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={onClose} className="flex-1">
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={submitting ? <PiSpinner size={13} className="animate-spin" /> : <PiUserPlus size={13} />}
                disabled={submitting}
                className="flex-1"
              >
                {submitting ? "Adding…" : "Add Member"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

// ─── 3D Toggle Component ─────────────────────────────────────────────────
interface Toggle3DProps {
  active: boolean;
  disabled?: boolean;
  onToggle: () => void;
  activeColor: string;
  label: string;
}

function Toggle3D({ active, disabled = false, onToggle, activeColor, label }: Toggle3DProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-label={`Toggle ${label}`}
      title={disabled ? `Enable previous permission first` : `${active ? "Disable" : "Enable"} ${label}`}
      style={{ WebkitTapHighlightColor: "transparent" }}
      className={[
        "flex flex-col items-center gap-1 select-none outline-none focus-visible:ring-2 focus-visible:ring-offset-1 rounded-lg",
        disabled ? "opacity-25 cursor-not-allowed" : "cursor-pointer",
      ].join(" ")}
    >
      {/* Track */}
      <div
        className="relative rounded-full transition-all"
        style={{
          width: 44,
          height: 24,
          background: active
            ? `linear-gradient(180deg, ${activeColor}ee 0%, ${activeColor} 100%)`
            : "linear-gradient(180deg, #d4d4d8 0%, #a1a1aa 100%)",
          boxShadow: active
            ? `0 1px 3px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.15), 0 0 0 1.5px ${activeColor}55`
            : "0 1px 3px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.18), 0 0 0 1px rgba(0,0,0,0.08)",
          transition: "all 0.25s cubic-bezier(0.34,1.56,0.64,1)",
        }}
      >
        {/* Knob */}
        <div
          className="absolute top-[3px] rounded-full"
          style={{
            width: 18,
            height: 18,
            left: active ? 23 : 3,
            background: "linear-gradient(180deg, #ffffff 0%, #f0f0f0 100%)",
            boxShadow: active
              ? "0 2px 6px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.9)"
              : "0 2px 4px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.85)",
            transition: "left 0.25s cubic-bezier(0.34,1.56,0.64,1)",
          }}
        />
        {/* Shine overlay */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: "linear-gradient(180deg, rgba(255,255,255,0.18) 0%, transparent 60%)",
          }}
        />
      </div>
      {/* Label */}
      <span
        className="font-heading font-700 uppercase tracking-widest"
        style={{
          fontSize: 9,
          color: active ? "var(--color-ink)" : "var(--color-ink-muted)",
          transition: "color 0.2s",
          letterSpacing: "0.08em",
        }}
      >
        {label}
      </span>
    </button>
  );
}

// ─── AccessBadge (replaces AccessPill) ───────────────────────────────────
function AccessBadge({ view, edit, del }: { view: boolean; edit: boolean; del: boolean }) {
  if (!view) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-heading font-600 text-[10px] uppercase tracking-wide"
      style={{ background: "rgba(90,95,107,0.07)", color: "#8a8f9e", border: "1px solid rgba(90,95,107,0.13)" }}>
      <PiXCircle size={10} /> No Access
    </span>
  );
  if (del) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-heading font-600 text-[10px] uppercase tracking-wide"
      style={{ background: "rgba(182,134,60,0.09)", color: "#92691F", border: "1px solid rgba(182,134,60,0.22)" }}>
      <PiShieldCheck size={10} /> Full Control
    </span>
  );
  if (edit) return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-heading font-600 text-[10px] uppercase tracking-wide"
      style={{ background: "rgba(31,111,84,0.08)", color: "#1F6F54", border: "1px solid rgba(31,111,84,0.18)" }}>
      <PiPencilSimple size={10} /> View & Edit
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-heading font-600 text-[10px] uppercase tracking-wide"
      style={{ background: "rgba(76,92,119,0.07)", color: "#4C5C77", border: "1px solid rgba(76,92,119,0.18)" }}>
      <PiEye size={10} /> View Only
    </span>
  );
}

// ─── Permission Row ───────────────────────────────────────────────────────
interface PermRowProps {
  mod: { id: string; emoji: string; desc: string };
  perm: ModuleAccess;
  roleId: string;
  onToggle: (mod: string, key: keyof ModuleAccess) => void;
  roleColor: string;
}

const PERM_TOGGLES: { key: keyof ModuleAccess; label: string; color: string }[] = [
  { key: "view",   label: "View",   color: "#4C5C77" },
  { key: "edit",   label: "Edit",   color: "#1F6F54" },
  { key: "delete", label: "Delete", color: "#B3432D" },
];

function PermRow({ mod, perm, onToggle }: PermRowProps) {
  return (
    <div className="flex items-center gap-4 px-5 py-3.5 group hover:bg-[var(--color-canvas)] transition-colors duration-150">
      {/* Module icon + name */}
      <span className="text-[18px] w-7 flex-shrink-0 text-center leading-none">{mod.emoji}</span>
      <div className="flex-1 min-w-0">
        <p className="font-heading font-600 text-[13.5px] text-[var(--color-ink)] leading-tight">{mod.id}</p>
        <p className="text-[10.5px] text-[var(--color-ink-muted)] mt-0.5 leading-tight hidden sm:block">{mod.desc}</p>
      </div>
      {/* Access badge — hidden on small */}
      <div className="hidden lg:block flex-shrink-0 w-[105px] text-right">
        <AccessBadge view={perm.view} edit={perm.edit} del={perm.delete} />
      </div>
      {/* Toggles */}
      <div className="flex items-end gap-4 flex-shrink-0">
        {PERM_TOGGLES.map(({ key, label, color }) => (
          <Toggle3D
            key={key}
            active={perm[key]}
            disabled={key === "edit" ? !perm.view : key === "delete" ? !perm.edit : false}
            onToggle={() => onToggle(mod.id, key)}
            activeColor={color}
            label={label.slice(0, 3)}
          />
        ))}
      </div>
    </div>
  );
}

// ─── RolesPermissionsPanel ────────────────────────────────────────────────
function RolesPermissionsPanel() {
  const [selectedRole, setSelectedRole] = useState("institute_owner");
  const [expandedCompare, setExpandedCompare] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteDefaultRole, setInviteDefaultRole] = useState<string | undefined>(undefined);
  const [staffMembers, setStaffMembers] = useState<FacultyMember[]>([]);
  const [staffLoading, setStaffLoading] = useState(true);
  const [savedRole, setSavedRole] = useState<string | null>(null);

  const [permissions, setPermissions] = useState(() => {
    const init: Record<string, Record<string, ModuleAccess>> = {};
    CANONICAL_ROLE_CONFIGS.forEach((r) => { init[r.id] = { ...r.modules }; });
    return init;
  });

  const fetchStaff = useCallback(async () => {
    setStaffLoading(true);
    try {
      const res = await fetch("/api/faculty", { credentials: "include", cache: "no-store" });
      const json = await res.json();
      if (res.ok && Array.isArray(json)) setStaffMembers(json);
      else if (res.ok && Array.isArray(json?.data)) setStaffMembers(json.data);
    } catch { /* silent */ } finally { setStaffLoading(false); }
  }, []);

  useEffect(() => { void fetchStaff(); }, [fetchStaff]);

  function toggle(roleId: string, mod: string, perm: keyof ModuleAccess) {
    setPermissions((prev) => ({
      ...prev,
      [roleId]: { ...prev[roleId], [mod]: { ...prev[roleId][mod], [perm]: !prev[roleId][mod][perm] } },
    }));
  }

  const roleConfig = CANONICAL_ROLE_CONFIGS.find((r) => r.id === selectedRole)!;
  const current = permissions[selectedRole];
  const accessCount = ALL_MODULES.filter((m) => current[m.id].view).length;

  const staffByRole: Record<string, FacultyMember[]> = {};
  CANONICAL_ROLE_CONFIGS.forEach((r) => { staffByRole[r.id] = []; });
  staffMembers.forEach((m) => { if (staffByRole[m.role]) staffByRole[m.role].push(m); });
  const roleStaff = staffByRole[selectedRole] ?? [];

  function handleSave() {
    setSavedRole(roleConfig.label);
    setTimeout(() => setSavedRole(null), 3200);
  }

  function openInviteForRole(roleId?: string) {
    setInviteDefaultRole(roleId);
    setInviteOpen(true);
  }

  return (
    <div className="space-y-5">

      {/* ── Header row ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-heading font-700 text-[17px] text-[var(--color-ink)] leading-tight">
            Roles & Permissions
          </h3>
          <p className="text-[13px] text-[var(--color-ink-secondary)] mt-0.5">
            Define exactly what each role can see, edit, or delete across the platform.
          </p>
        </div>
        <button
          onClick={() => openInviteForRole(undefined)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl font-heading font-600 text-sm text-white flex-shrink-0 transition-all hover:opacity-90 active:scale-[0.97]"
          style={{
            background: "linear-gradient(135deg, #92691F 0%, #b8862a 100%)",
            boxShadow: "0 2px 8px rgba(182,134,60,0.35), inset 0 1px 0 rgba(255,255,255,0.15)",
          }}
        >
          <PiUserPlus size={15} /> Add Staff
        </button>
      </div>

      {/* ── Role selector — horizontal pill tabs ───────────────────────── */}
      <div
        className="flex gap-2 p-1.5 rounded-2xl overflow-x-auto"
        style={{
          background: "var(--color-canvas)",
          border: "1px solid var(--color-hairline)",
          scrollbarWidth: "none",
        }}
      >
        {CANONICAL_ROLE_CONFIGS.map((r) => {
          const isSelected = selectedRole === r.id;
          const memberCount = staffByRole[r.id]?.length ?? 0;
          const modCount = ALL_MODULES.filter((m) => permissions[r.id][m.id].view).length;
          return (
            <button
              key={r.id}
              onClick={() => setSelectedRole(r.id)}
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl flex-shrink-0 transition-all duration-200 group"
              style={isSelected ? {
                background: `linear-gradient(135deg, ${r.bgColor} 0%, ${r.bgColor.replace("0.07", "0.12")} 100%)`,
                border: `1.5px solid ${r.borderColor}`,
                boxShadow: `0 2px 8px ${r.bgColor.replace("0.07", "0.18")}, inset 0 1px 0 rgba(255,255,255,0.4)`,
              } : {
                background: "transparent",
                border: "1.5px solid transparent",
              }}
            >
              {/* Role icon */}
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all"
                style={isSelected ? {
                  background: "white",
                  color: r.color,
                  boxShadow: `0 1px 4px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.9)`,
                  border: `1.5px solid ${r.borderColor}`,
                } : {
                  background: r.bgColor,
                  color: r.color,
                  border: `1.5px solid ${r.borderColor}`,
                }}
              >
                {r.icon}
              </div>
              {/* Text */}
              <div className="text-left">
                <p className="font-heading font-700 text-[12.5px] leading-tight"
                  style={{ color: isSelected ? r.color : "var(--color-ink)" }}>
                  {r.label}
                </p>
                <p className="font-mono text-[9.5px] leading-tight mt-0.5"
                  style={{ color: isSelected ? r.color : "var(--color-ink-muted)", opacity: isSelected ? 0.8 : 1 }}>
                  {modCount} modules{!staffLoading ? ` · ${memberCount} ${memberCount === 1 ? "person" : "people"}` : ""}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Role detail card ────────────────────────────────────────────── */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{
          border: `1.5px solid ${roleConfig.borderColor}`,
          boxShadow: `0 4px 24px ${roleConfig.bgColor.replace("0.07", "0.12")}, 0 1px 4px rgba(0,0,0,0.06)`,
        }}
      >
        {/* Card header */}
        <div
          className="flex items-center gap-4 px-6 py-4"
          style={{
            background: `linear-gradient(135deg, ${roleConfig.bgColor} 0%, rgba(255,255,255,0.6) 100%)`,
            borderBottom: `1px solid ${roleConfig.borderColor}`,
          }}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
            style={{
              background: "white",
              color: roleConfig.color,
              border: `2px solid ${roleConfig.borderColor}`,
              boxShadow: `0 2px 8px rgba(0,0,0,0.1), inset 0 1px 0 rgba(255,255,255,0.9)`,
            }}
          >
            {roleConfig.icon}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="font-heading font-700 text-[15px] text-[var(--color-ink)]">{roleConfig.label}</h3>
              <span
                className="font-mono text-[10px] px-2.5 py-0.5 rounded-full font-600"
                style={{
                  color: roleConfig.color,
                  background: "white",
                  border: `1px solid ${roleConfig.borderColor}`,
                  boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                }}
              >
                {accessCount}/{ALL_MODULES.length} modules
              </span>
            </div>
            <p className="text-[12.5px] text-[var(--color-ink-secondary)] mt-0.5">{roleConfig.tagline}</p>
          </div>
          {roleConfig.id !== "institute_owner" && (
            <button
              onClick={() => openInviteForRole(roleConfig.id)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-heading font-600 border flex-shrink-0 transition-all hover:shadow-sm active:scale-[0.97]"
              style={{
                color: roleConfig.color,
                borderColor: roleConfig.borderColor,
                background: "white",
                boxShadow: "0 1px 3px rgba(0,0,0,0.07)",
              }}
            >
              <PiUserPlus size={13} /> Invite
            </button>
          )}
        </div>

        {/* Two-column: permissions left, members right */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px]" style={{ background: "var(--color-surface)" }}>

          {/* LEFT: Access scope */}
          <div style={{ borderRight: "1px solid var(--color-hairline)" }}>
            {/* Sub-header */}
            <div
              className="flex items-center gap-2 px-6 py-3"
              style={{
                background: "var(--color-canvas)",
                borderBottom: "1px solid var(--color-hairline)",
              }}
            >
              <PiLock size={12} className="text-[var(--color-ink-muted)]" />
              <span className="font-heading font-600 text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
                Access Scope
              </span>
              <div className="ml-auto flex items-center gap-4">
                {/* Toggle legend */}
                {[
                  { label: "View", color: "#4C5C77" },
                  { label: "Edit", color: "#1F6F54" },
                  { label: "Delete", color: "#B3432D" },
                ].map(({ label, color }) => (
                  <span key={label} className="flex items-center gap-1 font-mono text-[9px]" style={{ color }}>
                    <span className="inline-block w-2 h-2 rounded-full" style={{ background: color }} />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Permission rows */}
            <div className="divide-y" style={{ borderColor: "var(--color-hairline)" }}>
              {ALL_MODULES.map((mod) => (
                <PermRow
                  key={mod.id}
                  mod={mod}
                  perm={current[mod.id]}
                  roleId={selectedRole}
                  onToggle={(modId, key) => toggle(selectedRole, modId, key)}
                  roleColor={roleConfig.color}
                />
              ))}
            </div>

            {/* Save footer */}
            <div
              className="flex items-center justify-between px-6 py-3.5"
              style={{
                background: "var(--color-canvas)",
                borderTop: "1px solid var(--color-hairline)",
              }}
            >
              <p className="flex items-center gap-1.5 text-[10.5px] text-[var(--color-ink-muted)]">
                <PiInfo size={12} />
                <span>Edit requires View · Delete requires Edit</span>
              </p>
              <button
                onClick={handleSave}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-white font-heading font-600 text-[12.5px] transition-all hover:opacity-90 active:scale-[0.97]"
                style={{
                  background: `linear-gradient(135deg, ${roleConfig.color} 0%, ${roleConfig.color}cc 100%)`,
                  boxShadow: `0 2px 8px ${roleConfig.color}44, inset 0 1px 0 rgba(255,255,255,0.15)`,
                }}
              >
                <PiFloppyDisk size={14} /> Save Changes
              </button>
            </div>
          </div>

          {/* RIGHT: Team members */}
          <div style={{ background: "var(--color-canvas)" }}>
            <div
              className="flex items-center gap-2 px-5 py-3"
              style={{ borderBottom: "1px solid var(--color-hairline)" }}
            >
              <PiUsers size={12} className="text-[var(--color-ink-muted)]" />
              <span className="font-heading font-600 text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-muted)]">
                Team Members
              </span>
              {!staffLoading && (
                <span className="ml-auto font-mono text-[10px] text-[var(--color-ink-muted)]">
                  {roleStaff.length} {roleStaff.length === 1 ? "person" : "people"}
                </span>
              )}
            </div>

            <div className="p-4 space-y-2">
              {staffLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div
                    className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin"
                    style={{ borderColor: `${roleConfig.color}44`, borderTopColor: roleConfig.color }}
                  />
                </div>
              ) : roleStaff.length === 0 ? (
                <div className="flex flex-col items-center text-center py-10 px-4">
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
                    style={{
                      background: roleConfig.bgColor,
                      border: `1.5px solid ${roleConfig.borderColor}`,
                    }}
                  >
                    <PiUsers size={20} style={{ color: roleConfig.color, opacity: 0.5 }} />
                  </div>
                  <p className="font-heading font-600 text-xs text-[var(--color-ink-muted)]">
                    No {roleConfig.label}s yet
                  </p>
                  {roleConfig.id !== "institute_owner" && (
                    <button
                      onClick={() => openInviteForRole(roleConfig.id)}
                      className="mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-heading font-600 border transition-all hover:shadow-sm"
                      style={{
                        color: roleConfig.color,
                        borderColor: roleConfig.borderColor,
                        background: "white",
                      }}
                    >
                      <PiUserPlus size={12} /> Add {roleConfig.label}
                    </button>
                  )}
                </div>
              ) : (
                roleStaff.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all hover:shadow-sm"
                    style={{
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-hairline)",
                    }}
                  >
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-heading font-700 text-[11px]"
                      style={{
                        background: `linear-gradient(135deg, ${roleConfig.bgColor} 0%, white 100%)`,
                        color: roleConfig.color,
                        border: `1.5px solid ${roleConfig.borderColor}`,
                        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                      }}
                    >
                      {getInitials(member.name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-heading font-600 text-[12px] text-[var(--color-ink)] truncate">
                        {member.name}
                      </p>
                      <p className="font-mono text-[9.5px] text-[var(--color-ink-muted)] truncate mt-0.5">
                        {member.email}
                      </p>
                    </div>
                    <span
                      className="font-heading font-600 text-[9px] px-2 py-0.5 rounded-full flex-shrink-0 uppercase tracking-wide"
                      style={member.status === "active" ? {
                        background: "rgba(31,111,84,0.09)",
                        color: "#1F6F54",
                        border: "1px solid rgba(31,111,84,0.18)",
                      } : {
                        background: "rgba(90,95,107,0.07)",
                        color: "#8a8f9e",
                        border: "1px solid rgba(90,95,107,0.13)",
                      }}
                    >
                      {member.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Permission Matrix (collapsible) ────────────────────────────── */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{ border: "1px solid var(--color-hairline)", background: "var(--color-surface)" }}
      >
        <button
          className="w-full flex items-center justify-between px-6 py-4 hover:bg-[var(--color-canvas)] transition-colors"
          onClick={() => setExpandedCompare(!expandedCompare)}
        >
          <div className="text-left">
            <p className="font-heading font-600 text-[13.5px] text-[var(--color-ink)]">
              Permission Matrix — All Roles
            </p>
            <p className="text-[11.5px] text-[var(--color-ink-muted)] mt-0.5">
              Compare what every role can access at a glance
            </p>
          </div>
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--color-canvas)", border: "1px solid var(--color-hairline)" }}
          >
            {expandedCompare
              ? <PiCaretUp size={13} className="text-[var(--color-ink-muted)]" />
              : <PiCaretDown size={13} className="text-[var(--color-ink-muted)]" />}
          </div>
        </button>

        {expandedCompare && (
          <div style={{ borderTop: "1px solid var(--color-hairline)" }} className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--color-hairline)", background: "var(--color-canvas)" }}>
                  <th className="px-5 py-3 font-heading font-600 text-[10px] uppercase tracking-wide text-[var(--color-ink-muted)] w-40">
                    Module
                  </th>
                  {CANONICAL_ROLE_CONFIGS.map((r) => (
                    <th key={r.id} className="px-3 py-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <div
                          className="w-6 h-6 rounded-full flex items-center justify-center"
                          style={{ background: r.bgColor, color: r.color, border: `1px solid ${r.borderColor}` }}
                        >
                          {r.icon}
                        </div>
                        <span className="font-heading font-600 text-[10px]" style={{ color: r.color }}>{r.label}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ALL_MODULES.map((mod, i) => (
                  <tr
                    key={mod.id}
                    className="hover:bg-[var(--color-canvas)] transition-colors"
                    style={{ borderBottom: i < ALL_MODULES.length - 1 ? "1px solid var(--color-hairline)" : "none" }}
                  >
                    <td className="px-5 py-2.5">
                      <span className="flex items-center gap-2 text-[12px] font-body text-[var(--color-ink)]">
                        <span>{mod.emoji}</span>{mod.id}
                      </span>
                    </td>
                    {CANONICAL_ROLE_CONFIGS.map((r) => {
                      const p = permissions[r.id][mod.id];
                      return (
                        <td key={r.id} className="px-3 py-2.5 text-center">
                          {!p.view ? (
                            <span className="text-[var(--color-ink-muted)] text-sm">—</span>
                          ) : p.delete ? (
                            <span className="font-heading font-700 text-[10px]" style={{ color: "#92691F" }}>Full</span>
                          ) : p.edit ? (
                            <span className="font-heading font-700 text-[10px]" style={{ color: "#1F6F54" }}>Edit</span>
                          ) : (
                            <span className="font-heading font-700 text-[10px]" style={{ color: "#4C5C77" }}>View</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Save toast ──────────────────────────────────────────────────── */}
      {savedRole && (
        <div
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-5 py-3 rounded-2xl text-white font-heading font-600 text-sm"
          style={{
            background: "linear-gradient(135deg, #1F6F54 0%, #166046 100%)",
            boxShadow: "0 8px 24px rgba(31,111,84,0.35), 0 2px 8px rgba(0,0,0,0.12)",
          }}
        >
          <PiCheckCircle size={17} /> Permissions saved for <strong>{savedRole}</strong>
        </div>
      )}

      {/* ── Invite modal ────────────────────────────────────────────────── */}
      <InviteStaffModal
        open={inviteOpen}
        defaultRole={inviteDefaultRole}
        onClose={() => setInviteOpen(false)}
        onSuccess={fetchStaff}
      />
    </div>
  );
}

// ─── InstituteProfilePanel component ──────────────────────────────────────

// ─── InstituteProfilePanel component ──────────────────────────────────────

interface InstituteProfileData {
  id: string;
  name: string;
  slug: string;
  status: string;
  logoUrl?: string;
  phone?: string;
  supportEmail?: string;
  website?: string;
  address?: string;
}

function InstituteProfilePanel() {
  const { refresh } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");
  const [logoUrl, setLogoUrl] = useState("");

  function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setToast({ type: "error", message: "Logo file size must be less than 2MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/institute/profile", {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        const d = json.data as InstituteProfileData;
        setName(d.name ?? "");
        setPhone(d.phone ?? "");
        setSupportEmail(d.supportEmail ?? "");
        setWebsite(d.website ?? "");
        setAddress(d.address ?? "");
        setLogoUrl(d.logoUrl ?? "");
      }
    } catch {
      // Silent fail — fields remain empty
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchProfile();
  }, [fetchProfile]);

  async function handleSave() {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/institute/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          supportEmail: supportEmail.trim(),
          website: website.trim(),
          address: address.trim(),
          logoUrl: logoUrl || "",
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setToast({ type: "success", message: "Institute profile saved." });
        await refresh();
      } else {
        setToast({ type: "error", message: json?.error?.message ?? "Could not save." });
      }
    } catch (err) {
      setToast({ type: "error", message: (err as Error).message || "Network error." });
    } finally {
      setSaving(false);
      // Auto-dismiss toast after 3s
      setTimeout(() => setToast(null), 3000);
    }
  }

  if (loading) {
    return (
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 flex items-center justify-center">
        <PiSpinner size={22} className="animate-spin text-[var(--color-gold)]" />
      </div>
    );
  }

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 sm:p-5 space-y-4">
      <h3 className="font-heading font-600 text-base text-[var(--color-ink)]">Institute Profile</h3>

      {/* Institute Logo Upload */}
      <div className="p-3.5 bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] flex items-center gap-4">
        <div className="w-14 h-14 rounded-md bg-[var(--color-surface)] border border-[var(--color-hairline-strong)] flex items-center justify-center overflow-hidden flex-shrink-0">
          {logoUrl ? (
            <img src={logoUrl} alt="Institute Logo" className="w-full h-full object-contain p-0.5" />
          ) : (
            <PiBuildings size={24} className="text-[var(--color-ink-muted)]" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <p className="font-heading text-xs font-600 text-[var(--color-ink)]">Institute Logo</p>
          <p className="text-[11px] text-[var(--color-ink-muted)]">Upload an optional brand logo (PNG, JPG, SVG, max 2MB) displayed on topbar & student receipts.</p>
          <div className="flex items-center gap-2 pt-0.5">
            <input
              type="file"
              id="settings-logo-file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoChange}
              className="hidden"
            />
            <label
              htmlFor="settings-logo-file"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-primary)] text-xs font-heading font-600 text-[var(--color-ink)] rounded cursor-pointer transition-colors shadow-2xs"
            >
              <PiUploadSimple size={13} />
              {logoUrl ? "Change Logo" : "Upload Logo"}
            </label>
            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl("")}
                className="text-xs text-[var(--color-danger)] hover:underline cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <Input label="Institute Name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Input label="Email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
        <Input label="Website" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>
      <div>
        <label className="font-heading text-[10px] font-600 uppercase tracking-wide text-[var(--color-ink-muted)] block mb-1.5">Address</label>
        <textarea
          className="w-full px-3 py-2 text-sm bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] text-[var(--color-ink)] h-20 resize-none focus:outline-none focus:border-[var(--color-gold)]"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>

      {toast && (
        <div className={cn(
          "flex items-center gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-sm font-heading font-600",
          toast.type === "success"
            ? "bg-[rgba(31,111,84,0.08)] text-[var(--color-success)] border border-[rgba(31,111,84,0.2)]"
            : "bg-[rgba(179,67,45,0.08)] text-[var(--color-danger)] border border-[rgba(179,67,45,0.2)]"
        )}>
          {toast.type === "success" ? <PiCheckCircle size={15} /> : <PiXCircle size={15} />}
          {toast.message}
        </div>
      )}

      <Button
        variant="primary"
        size="sm"
        icon={saving ? <PiSpinner size={14} className="animate-spin" /> : <PiFloppyDisk size={14} />}
        onClick={handleSave}
        disabled={saving}
      >
        {saving ? "Saving…" : "Save Changes"}
      </Button>
    </div>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("Institute");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="max-w-[1000px] mx-auto">
      <div className="mb-4 sm:mb-6">
        <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Settings</h1>
        <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Configure your institute, roles, and integrations</p>
      </div>

      {/* Mobile: tab pills (scrollable) / Desktop: sidebar + content */}
      <div className="flex flex-col sm:flex-row gap-4 sm:gap-6">

        {/* Nav — horizontal scrollable pills on mobile, vertical sidebar on desktop */}
        <div className="sm:w-48 sm:flex-shrink-0">
          <nav className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-x-visible pb-1 sm:pb-0">
            {TABS.map((tab) => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={cn(
                  "flex-shrink-0 sm:w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-sm)] text-left",
                  "font-heading font-600 text-xs sm:text-sm transition-all duration-150 whitespace-nowrap",
                  activeTab === tab
                    ? "bg-[var(--color-gold-light)] text-[var(--color-gold-text)] border border-[rgba(182,134,60,0.25)]"
                    : "text-[var(--color-ink-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)] border border-transparent"
                )}>
                {tab}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {activeTab === "Institute" && (
            <InstituteProfilePanel />
          )}

          {activeTab === "Roles & Permissions" && (
            <RolesPermissionsPanel />
          )}

          {activeTab === "Integrations" && (
            <div className="space-y-4">
              <WhatsAppConnectPanel />
              {[
                {
                  title: "WhatsApp Business Cloud API",
                  desc: "Official Meta Business API for high-volume template broadcasts.",
                  icon: <PiWhatsappLogo size={20} className="text-[#25D366]" />,
                  tier: "Business API",
                  connected: false,
                },
                {
                  title: "WhatsApp Click-to-Chat (Fallback)",
                  desc: "One-off wa.me links when Owner WhatsApp is not linked. Works out of the box.",
                  icon: <PiWhatsappLogo size={20} className="text-[#25D366]" />,
                  tier: "Free",
                  connected: true,
                },
                {
                  title: "Razorpay Payment Gateway",
                  desc: "Online fee collection via UPI, cards, net banking. Requires Razorpay account.",
                  icon: <PiKey size={20} className="text-[var(--color-gold-text)]" />,
                  tier: "Paid",
                  connected: false,
                },
              ].map((integration) => (
                <div key={integration.title} className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 flex items-start gap-3 sm:gap-4">
                  <div className="w-10 h-10 rounded-[var(--radius-sm)] bg-[var(--color-canvas)] border border-[var(--color-hairline)] flex items-center justify-center flex-shrink-0">
                    {integration.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start sm:items-center gap-2 mb-0.5 flex-wrap">
                      <h4 className="font-heading font-600 text-sm text-[var(--color-ink)]">{integration.title}</h4>
                      <span className={cn("badge flex-shrink-0", integration.tier === "Free" ? "badge-success" : "badge-gold")}>
                        {integration.tier}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-ink-secondary)] leading-relaxed">{integration.desc}</p>
                  </div>
                  <Button variant={integration.connected ? "ghost" : "secondary"} size="sm" className="flex-shrink-0 mt-1">
                    {integration.connected ? "Connected ✓" : "Connect"}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {activeTab === "Billing" && (
            <BillingSubscriptionPanel />
          )}

          {activeTab === "Branches" && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 text-center">
              <p className="text-sm text-[var(--color-ink-muted)]">Branches settings — full module in progress.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
