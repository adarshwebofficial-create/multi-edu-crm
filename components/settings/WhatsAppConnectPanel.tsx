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
} from "react-icons/pi";

interface WAStatus {
  configured: boolean;
  status: "connected" | "qr" | "connecting" | "disconnected";
  qrCode: string | null;
  phone: string | null;
  name: string | null;
  lastError: string | null;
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

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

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
