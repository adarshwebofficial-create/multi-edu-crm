"use client";

import React, { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import {
  PiWhatsappLogo,
  PiQrCode,
  PiCheckCircle,
  PiWarningCircle,
  PiInfo,
  PiSpinner,
  PiPaperPlaneTilt,
  PiSignOut,
  PiShieldWarning,
  PiArrowsClockwise,
  PiPencilSimple,
  PiClock,
  PiBellRinging,
} from "react-icons/pi";

interface WAStatus {
  configured: boolean;
  status: "connected" | "qr" | "connecting" | "disconnected";
  qrCode: string | null;
  phone: string | null;
  name: string | null;
  lastError: string | null;
}

type RuleKey =
  | "absentAlert"
  | "resultAlert"
  | "feeReceiptAlert"
  | "feeOverdueAlert"
  | "leadWelcomeAlert";

interface RuleConfig {
  enabled: boolean;
  delayMinutes: number;
  delayDays: number;
}

type RulesMap = Record<RuleKey, RuleConfig>;

const DEFAULT_RULES: RulesMap = {
  absentAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
  resultAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
  feeReceiptAlert: { enabled: true, delayMinutes: 0, delayDays: 0 },
  feeOverdueAlert: { enabled: false, delayMinutes: 0, delayDays: 3 },
  leadWelcomeAlert: { enabled: false, delayMinutes: 0, delayDays: 0 },
};

const RULE_META: {
  key: RuleKey;
  title: string;
  desc: string;
  delayHint: string;
}[] = [
  {
    key: "absentAlert",
    title: "Student Absent Alert",
    desc: "Attendance mein student absent mark hone par parent ke WhatsApp par automatic message jaaye.",
    delayHint: "Kitni der baad bhejna hai (e.g. Immediate ya 15–30 min baad)",
  },
  {
    key: "resultAlert",
    title: "Test / Exam Result Alert",
    desc: "Result publish ya marks enter hone par parent/student ko marks & percentage WhatsApp par bheje.",
    delayHint: "Result publish hone ke turant baad ya kuch min/din baad",
  },
  {
    key: "feeReceiptAlert",
    title: "Fee Payment Receipt",
    desc: "Fee collect hone par parent ko paid amount, receipt number aur remaining balance ka confirmation bheje.",
    delayHint: "Fee collect hone ke turant baad ya delay ke saath",
  },
  {
    key: "feeOverdueAlert",
    title: "Fee Overdue / Due Reminder",
    desc: "Jinki fee due date ke baad bhi baaki hai, unhe automatic/scheduled fee reminder bheje.",
    delayHint: "Due date ke kitne din baad overdue reminder jaaye",
  },
  {
    key: "leadWelcomeAlert",
    title: "New Enquiry / Lead Welcome",
    desc: "Naya admission enquiry/lead CRM mein add hone par student/parent ko welcome message bheje.",
    delayHint: "Enquiry add hone ke turant baad ya kuch minute baad",
  },
];

function formatDelayLabel(rule: RuleConfig, isOverdue = false): string {
  const days = rule.delayDays || 0;
  const mins = rule.delayMinutes || 0;
  if (days === 0 && mins === 0) {
    return isOverdue ? "Immediate (Same Day)" : "Immediate (Turant)";
  }
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} Day${days > 1 ? "s" : ""}`);
  if (mins > 0) parts.push(`${mins} Min`);
  return isOverdue ? `After ${parts.join(" ")} Overdue` : `After ${parts.join(" ")}`;
}

export function WhatsAppConnectPanel() {
  const { user } = useAuth();
  const canManage = user?.role === "institute_owner" || user?.role === "admin";

  const [wa, setWa] = useState<WAStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Test message state
  const [testPhone, setTestPhone] = useState("");
  const [testMsg, setTestMsg] = useState(
    "Namaste! Yeh Expecto EduCRM se ek test WhatsApp message hai."
  );
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Auto-alert rules state
  const [rules, setRules] = useState<RulesMap>(DEFAULT_RULES);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [savingRuleKey, setSavingRuleKey] = useState<RuleKey | null>(null);
  const [editingRule, setEditingRule] = useState<RuleKey | null>(null);
  const [editDays, setEditDays] = useState(0);
  const [editMinutes, setEditMinutes] = useState(0);
  const [runningOverdue, setRunningOverdue] = useState(false);
  const [overdueResult, setOverdueResult] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp/status", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success) {
        setWa(json.data);
        setError(null);
      } else {
        setError(json?.error?.message || "Unable to fetch WhatsApp status.");
      }
    } catch {
      setError("Network error while checking WhatsApp status.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRules = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp/rules", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success && json.data?.rules) {
        setRules(json.data.rules);
      }
    } catch {
      // keep defaults
    } finally {
      setRulesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchRules();
  }, [fetchStatus, fetchRules]);

  async function saveRulePatch(key: RuleKey, patch: Partial<RuleConfig>) {
    setSavingRuleKey(key);
    const updated = { ...rules[key], ...patch };
    setRules((prev) => ({ ...prev, [key]: updated }));
    try {
      const res = await fetch("/api/whatsapp/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: { [key]: updated } }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data?.rules) {
        setRules(json.data.rules);
      }
    } finally {
      setSavingRuleKey(null);
    }
  }

  function openEditModal(key: RuleKey) {
    setEditingRule(key);
    setEditDays(rules[key].delayDays || 0);
    setEditMinutes(rules[key].delayMinutes || 0);
  }

  async function handleSaveTiming(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRule) return;
    await saveRulePatch(editingRule, {
      delayDays: Math.max(0, Math.min(30, Number(editDays) || 0)),
      delayMinutes: Math.max(0, Math.min(1440, Number(editMinutes) || 0)),
    });
    setEditingRule(null);
  }

  async function handleRunOverdueNow() {
    setRunningOverdue(true);
    setOverdueResult(null);
    try {
      const res = await fetch("/api/whatsapp/overdue-run", { method: "POST" });
      const json = await res.json();
      if (res.ok && json.success) {
        setOverdueResult(
          `Sent ${json.data.sentCount} overdue reminder(s) (Skipped: ${json.data.skippedCount}).`
        );
      } else {
        setOverdueResult(json?.error?.message || "Could not send overdue reminders.");
      }
    } catch {
      setOverdueResult("Network error while running overdue reminders.");
    } finally {
      setRunningOverdue(false);
    }
  }

  // Auto-poll every 3s while QR is waiting to be scanned or connecting
  useEffect(() => {
    if (!wa || (wa.status !== "qr" && wa.status !== "connecting")) return;
    const timer = setInterval(fetchStatus, 3000);
    return () => clearInterval(timer);
  }, [wa, fetchStatus]);

  async function handleConnect() {
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/whatsapp/connect", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || "Failed to start WhatsApp connection.");
      } else {
        setWa(json.data);
      }
    } catch {
      setError("Failed to reach server.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDisconnect() {
    setActionLoading(true);
    setError(null);
    setTestFeedback(null);
    try {
      const res = await fetch("/api/whatsapp/disconnect", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || "Failed to disconnect WhatsApp.");
      } else {
        await fetchStatus();
      }
    } catch {
      setError("Failed to disconnect WhatsApp.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleSendTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testPhone.trim() || !testMsg.trim()) return;
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: testPhone.trim(), message: testMsg.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setTestFeedback({
          type: "error",
          text: json?.error?.message || "Message send failed.",
        });
      } else {
        setTestFeedback({
          type: "success",
          text: `Test message sent to +${json.data.phone}!`,
        });
      }
    } catch {
      setTestFeedback({ type: "error", text: "Network error sending test." });
    } finally {
      setSendingTest(false);
    }
  }

  const isConnected = wa?.status === "connected";
  const isWaitingQr = wa?.status === "qr" && wa?.qrCode;
  const isConnecting = wa?.status === "connecting";

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
        <div className="w-11 h-11 rounded-[var(--radius-sm)] bg-[#25D366]/10 border border-[#25D366]/25 flex items-center justify-center flex-shrink-0">
          <PiWhatsappLogo size={22} className="text-[#25D366]" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-heading font-600 text-base text-[var(--color-ink)]">
              WhatsApp Auto-Sender (Owner Number)
            </h4>
            <span className="badge badge-success">Free • Background Mode</span>
            {loading ? (
              <span className="badge badge-neutral">Checking...</span>
            ) : isConnected ? (
              <span className="badge badge-success inline-flex items-center gap-1">
                <PiCheckCircle size={13} /> Connected
              </span>
            ) : isWaitingQr || isConnecting ? (
              <span className="badge badge-gold">Waiting for Scan</span>
            ) : (
              <span className="badge badge-neutral">Not Connected</span>
            )}
          </div>
          <p className="text-xs text-[var(--color-ink-secondary)] mt-1 leading-relaxed">
            Apne institute ke WhatsApp number ko 1 baar QR scan karke link karein. Iske baad fee reminders, receipts aur alerts aapke number se automatically background mein send honge — bina koi extra tab ya app khole.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={fetchStatus}
            disabled={loading || actionLoading}
            title="Refresh status"
          >
            <PiArrowsClockwise size={15} className={cn(loading && "animate-spin")} />
          </Button>
          {canManage && !isConnected && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleConnect}
              disabled={actionLoading || wa?.configured === false}
            >
              {actionLoading || isConnecting ? (
                <>
                  <PiSpinner size={14} className="animate-spin mr-1.5" />
                  Generating QR...
                </>
              ) : (
                <>
                  <PiQrCode size={15} className="mr-1.5" />
                  {isWaitingQr ? "Refresh QR" : "Connect WhatsApp"}
                </>
              )}
            </Button>
          )}
          {canManage && isConnected && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDisconnect}
              disabled={actionLoading}
            >
              <PiSignOut size={15} className="mr-1.5" />
              Disconnect
            </Button>
          )}
        </div>
      </div>

      {/* Worker Not Configured Alert */}
      {wa && !wa.configured && (
        <div className="rounded-[var(--radius-sm)] border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
          <PiWarningCircle size={18} className="flex-shrink-0 mt-0.5 text-amber-600" />
          <div>
            <p className="font-600">WhatsApp Background Worker Server Not Linked</p>
            <p className="mt-0.5 opacity-90">
              Admin ko server par <code className="px-1 py-0.5 rounded bg-black/10">WA_WORKER_URL</code> aur{" "}
              <code className="px-1 py-0.5 rounded bg-black/10">WA_WORKER_SECRET</code> set karna hoga. Tab tak Fee page ka 1-Click <code className="px-1 py-0.5 rounded bg-black/10">wa.me</code> fallback kaam karta rahega.
            </p>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {(error || wa?.lastError) && wa?.configured !== false && (
        <div className="rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <PiWarningCircle size={18} className="flex-shrink-0 mt-0.5" />
          <div>{error || wa?.lastError}</div>
        </div>
      )}

      {/* QR Code Scanner Box */}
      {isWaitingQr && wa?.qrCode && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4 flex flex-col sm:flex-row items-center gap-5">
          <div className="bg-white p-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] shadow-sm flex-shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={wa.qrCode}
              alt="WhatsApp Link QR Code"
              className="w-48 h-48 object-contain"
            />
          </div>
          <div className="space-y-2 text-xs text-[var(--color-ink-secondary)]">
            <p className="font-heading font-600 text-sm text-[var(--color-ink)]">
              Scan this QR Code from Owner&apos;s WhatsApp
            </p>
            <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
              <li>Apne phone mein <strong>WhatsApp</strong> kholein.</li>
              <li>
                <strong>Settings / 3-dots menu → Linked Devices</strong> par tap karein.
              </li>
              <li>
                <strong>Link a Device</strong> par click karein aur yeh QR code scan karein.
              </li>
              <li>
                Scan hote hi yeh page <strong>3–5 seconds</strong> mein automatically{" "}
                <strong className="text-[#1F6F54]">Connected</strong> show karega.
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Connected Info + Test Message Box */}
      {isConnected && (
        <div className="rounded-[var(--radius-md)] border border-[#25D366]/30 bg-[#25D366]/5 p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-xs">
              <span className="text-[var(--color-ink-secondary)]">Linked Number: </span>
              <strong className="text-[var(--color-ink)] font-600">
                +{wa?.phone} {wa?.name ? `(${wa.name})` : ""}
              </strong>
            </div>
            <span className="text-[11px] text-[#1F6F54] font-500">
              Session saved in database — background auto-send active
            </span>
          </div>

          <form onSubmit={handleSendTest} className="flex flex-col sm:flex-row gap-2 pt-1">
            <Input
              type="tel"
              placeholder="Test number (e.g. 9876543210)"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="sm:w-56 text-xs"
            />
            <Input
              type="text"
              placeholder="Test message"
              value={testMsg}
              onChange={(e) => setTestMsg(e.target.value)}
              className="flex-1 text-xs"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={sendingTest}>
              {sendingTest ? (
                <PiSpinner size={14} className="animate-spin mr-1.5" />
              ) : (
                <PiPaperPlaneTilt size={14} className="mr-1.5" />
              )}
              Send Test
            </Button>
          </form>

          {testFeedback && (
            <p
              className={cn(
                "text-xs font-500",
                testFeedback.type === "success" ? "text-[#1F6F54]" : "text-red-600"
              )}
            >
              {testFeedback.text}
            </p>
          )}
        </div>
      )}

      {/* Automatic WhatsApp Alerts — Owner Controls (Toggles + Edit Timing) */}
      <div className="rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <PiBellRinging size={17} className="text-[var(--color-accent)]" />
            <div>
              <h5 className="font-heading font-600 text-sm text-[var(--color-ink)]">
                Automatic WhatsApp Alerts (Owner Controls)
              </h5>
              <p className="text-[11px] text-[var(--color-ink-secondary)]">
                Select karein kaun se alerts automatically jaayein aur Edit par click karke timing (turant / kitne minute / kitne din baad) set karein.
              </p>
            </div>
          </div>
          {rulesLoading && <PiSpinner size={15} className="animate-spin text-[var(--color-ink-muted)]" />}
        </div>

        <div className="divide-y divide-[var(--color-hairline)] rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-surface)]">
          {RULE_META.map((item) => {
            const cfg = rules[item.key];
            const isOverdue = item.key === "feeOverdueAlert";
            const isSaving = savingRuleKey === item.key;

            return (
              <div
                key={item.key}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-heading font-600 text-xs sm:text-sm text-[var(--color-ink)]">
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-500 border",
                        cfg.enabled
                          ? "bg-[#25D366]/10 text-[#1F6F54] border-[#25D366]/30"
                          : "bg-black/5 text-[var(--color-ink-muted)] border-[var(--color-hairline)]"
                      )}
                    >
                      <PiClock size={11} />
                      {formatDelayLabel(cfg, isOverdue)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5 leading-relaxed">
                    {item.desc}
                  </p>
                  {isOverdue && overdueResult && (
                    <p className="text-[11px] font-500 text-[#1F6F54] mt-1">{overdueResult}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {isOverdue && canManage && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={handleRunOverdueNow}
                      disabled={runningOverdue || !isConnected}
                      title={
                        isConnected
                          ? "Send overdue reminders right now"
                          : "Connect WhatsApp first"
                      }
                    >
                      {runningOverdue ? (
                        <PiSpinner size={13} className="animate-spin mr-1" />
                      ) : (
                        <PiPaperPlaneTilt size={13} className="mr-1" />
                      )}
                      Run Now
                    </Button>
                  )}

                  {canManage && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => openEditModal(item.key)}
                      disabled={isSaving}
                    >
                      <PiPencilSimple size={13} className="mr-1" />
                      Edit
                    </Button>
                  )}

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cfg.enabled}
                    disabled={!canManage || isSaving}
                    onClick={() => saveRulePatch(item.key, { enabled: !cfg.enabled })}
                    title={cfg.enabled ? "Turn OFF auto-alert" : "Turn ON auto-alert"}
                    className={cn(
                      "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none",
                      cfg.enabled ? "bg-[#25D366]" : "bg-gray-300 dark:bg-gray-700",
                      (!canManage || isSaving) && "opacity-60 cursor-not-allowed"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                        cfg.enabled ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Timing Modal */}
      {editingRule && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] max-w-md w-full p-5 shadow-xl space-y-4">
            <div>
              <h4 className="font-heading font-600 text-base text-[var(--color-ink)]">
                Edit Timing — {RULE_META.find((r) => r.key === editingRule)?.title}
              </h4>
              <p className="text-xs text-[var(--color-ink-secondary)] mt-0.5">
                {RULE_META.find((r) => r.key === editingRule)?.delayHint}
              </p>
            </div>

            {/* Quick Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-600 text-[var(--color-ink-muted)] uppercase tracking-wide">
                Quick Select
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Immediate (Turant)", d: 0, m: 0 },
                  { label: "15 Min", d: 0, m: 15 },
                  { label: "30 Min", d: 0, m: 30 },
                  { label: "1 Hour", d: 0, m: 60 },
                  { label: "1 Day", d: 1, m: 0 },
                  { label: "3 Days", d: 3, m: 0 },
                  { label: "7 Days", d: 7, m: 0 },
                ].map((preset) => {
                  const active = editDays === preset.d && editMinutes === preset.m;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setEditDays(preset.d);
                        setEditMinutes(preset.m);
                      }}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs border transition-colors",
                        active
                          ? "bg-[#25D366]/15 border-[#25D366] text-[#1F6F54] font-600"
                          : "bg-[var(--color-canvas)] border-[var(--color-hairline)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSaveTiming} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-500 text-[var(--color-ink)] mb-1">
                    Days (0 – 30)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={30}
                    value={editDays}
                    onChange={(e) => setEditDays(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-500 text-[var(--color-ink)] mb-1">
                    Minutes (0 – 1440)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={1440}
                    value={editMinutes}
                    onChange={(e) => setEditMinutes(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingRule(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Save Timing
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* How It Works Guide (Visible to all users) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-heading font-600 text-[var(--color-ink)]">
            <PiInfo size={16} className="text-[var(--color-accent)]" />
            <span>How It Works (Kaise Kaam Karta Hai)</span>
          </div>
          <ul className="text-xs text-[var(--color-ink-secondary)] space-y-1.5 leading-relaxed list-disc list-inside">
            <li>
              <strong>1-Time QR Setup:</strong> Institute Owner ko sirf ek baar apna WhatsApp{" "}
              <em>Linked Devices</em> se scan karna hota hai.
            </li>
            <li>
              <strong>Permanent Session:</strong> Scan ke baad session securely database mein save ho jaati hai (server restart par bhi reconnect ho jaata hai).
            </li>
            <li>
              <strong>Auto Background Send:</strong> Fee reminders ya alerts trigger hone par messages seedha owner ke number se background mein jaate hain — koi extra browser ya app open nahi hota.
            </li>
            <li>
              <strong>Automatic Fallback:</strong> Agar WhatsApp linked nahi hai, toh CRM automatic <code className="px-1 rounded bg-black/5">wa.me</code> link open kar dega taaki kaam na ruke.
            </li>
          </ul>
        </div>

        {/* Important Notes & Safety Alerts */}
        <div className="rounded-[var(--radius-sm)] border border-amber-500/25 bg-amber-500/5 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-heading font-600 text-amber-800 dark:text-amber-200">
            <PiShieldWarning size={16} className="text-amber-600" />
            <span>Important Notes & Safety Alerts</span>
          </div>
          <ul className="text-xs text-[var(--color-ink-secondary)] space-y-1.5 leading-relaxed list-disc list-inside">
            <li>
              <strong>Anti-Ban Alert:</strong> Ek saath bahut zyada promotional/spam messages na bhejein. Sirf genuine parents &amp; students ke fee reminders aur updates ke liye use karein.
            </li>
            <li>
              <strong>Session Expiry Note:</strong> WhatsApp session tabhi logout hoti hai jab aap phone ke <em>Linked Devices</em> se manually unlink karein ya phone 14+ din offline rahe.
            </li>
            <li>
              <strong>Re-Scan:</strong> Agar kabhi status <em>Not Connected</em> dikhe, toh bas dubara <strong>Connect WhatsApp</strong> par click karke QR scan kar lein.
            </li>
            {!canManage && (
              <li>
                <strong>Permission Note:</strong> Sirf <em>Owner</em> ya <em>Admin</em> hi WhatsApp link/disconnect kar sakte hain.
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
