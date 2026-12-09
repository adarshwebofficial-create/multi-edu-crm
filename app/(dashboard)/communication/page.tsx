// TEMPORARILY DISABLED — WhatsApp API integration pending. Re-enable in components/shared/Sidebar.tsx ALL_NAV_ITEMS when ready.
"use client";
import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import {
  PiWhatsappLogo, PiPaperPlaneTilt, PiPlus, PiGear,
  PiArrowRight, PiLockKey, PiCrown, PiChatCircle,
} from "react-icons/pi";

interface Template {
  id: string;
  name: string;
  category: string;
  body: string;
  variables: string[];
}

const categoryColors: Record<string, string> = {
  fee_reminder: "badge-danger",
  absent_alert: "badge-gold",
  result_share: "badge-success",
  announcement: "badge-info",
  promotional: "badge-neutral",
};

const TABS = ["Templates", "Broadcast", "Automation Rules"];

export default function CommunicationPage() {
  const [activeTab, setActiveTab] = useState("Templates");
  const [templates] = useState<Template[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);

  const { user } = useAuth();
  const canUseWhatsApp = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "whatsAppAlerts"
  );
  const canUseBroadcast = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "whatsAppQueue"
  );

  const [upgradeModal, setUpgradeModal] = useState<{
    open: boolean;
    title?: string;
    message?: string;
    recommendedPlan?: "growth" | "enterprise";
  }>({ open: false });

  return (
    <div className="max-w-[1200px] mx-auto">
      <div className="flex items-center justify-between mb-4 sm:mb-6">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">Communication Hub</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">
            WhatsApp templates, broadcasts, and automation rules
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={canUseWhatsApp ? <PiPlus size={14} /> : <PiLockKey size={14} />}
          onClick={() => {
            if (!canUseWhatsApp) {
              setUpgradeModal({ open: true, title: "WhatsApp Templates — Growth Feature", message: "WhatsApp templates aur 1-click parent alerts Growth plan (₹70/mo) mein available hain. Upgrade karein.", recommendedPlan: "growth" });
            }
          }}
        >
          <span className="hidden sm:inline">New Template</span>
          <span className="sm:hidden">New</span>
        </Button>
      </div>

      {/* Plan lock banner for Starter */}
      {!canUseWhatsApp && (
        <div className="mb-4 flex items-center gap-3 p-3.5 bg-amber-50 border border-amber-200 rounded-xl">
          <PiLockKey size={18} className="text-amber-700 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-heading font-700 text-amber-800">WhatsApp Communication — Growth Plan Feature</p>
            <p className="text-[11px] text-amber-700 mt-0.5">
              1-click parent alerts, templates aur automation Growth (₹70/mo) aur Pro (₹100/mo) plan mein available hain.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            icon={<PiCrown size={13} />}
            className="text-amber-800 border-amber-300 hover:bg-amber-100 text-xs flex-shrink-0"
            onClick={() => setUpgradeModal({ open: true, title: "WhatsApp Communication — Growth Feature", message: "WhatsApp templates aur 1-click parent alerts Growth plan (₹70/mo) mein available hain. Absent ya fee overdue alerts automatically bhejein.", recommendedPlan: "growth" })}
          >
            Upgrade
          </Button>
        </div>
      )}

      <div className="flex items-center gap-0.5 mb-4 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-1 overflow-x-auto">
        {TABS.map((tab) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={cn(
              "px-3 sm:px-4 py-1.5 rounded-[var(--radius-sm)] font-heading font-600 text-xs transition-all duration-150 whitespace-nowrap",
              activeTab === tab ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
            )}>
            {tab}
          </button>
        ))}
      </div>

      {/* Templates tab */}
      {activeTab === "Templates" && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="col-span-1 sm:col-span-4 space-y-2">
            {templates.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <PiChatCircle size={32} className="text-[var(--color-ink-muted)] mb-3 opacity-40" />
                <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No templates yet</p>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">Create your first WhatsApp template using the button above.</p>
              </div>
            ) : (
              templates.map((t) => (
                <button key={t.id} onClick={() => setSelectedTemplate(t)}
                  className={cn(
                    "w-full text-left p-3 rounded-[var(--radius-sm)] border transition-all duration-150",
                    selectedTemplate?.id === t.id
                      ? "bg-[var(--color-gold-light)] border-[rgba(182,134,60,0.3)]"
                      : "bg-[var(--color-surface)] border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)]"
                  )}>
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="font-heading font-600 text-sm text-[var(--color-ink)]">{t.name}</p>
                    <PiWhatsappLogo size={14} className="text-[#25D366] flex-shrink-0" />
                  </div>
                  <span className={cn("badge", categoryColors[t.category])}>
                    {t.category.replace("_", " ")}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="col-span-1 sm:col-span-8 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 sm:p-5">
            {selectedTemplate === null ? (
              <div className="flex flex-col items-center justify-center py-16 text-center h-full">
                <PiChatCircle size={32} className="text-[var(--color-ink-muted)] mb-3 opacity-40" />
                <p className="font-heading font-600 text-sm text-[var(--color-ink)]">No templates yet</p>
                <p className="text-xs text-[var(--color-ink-muted)] mt-1">Create your first WhatsApp template using the button above.</p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-heading font-700 text-base text-[var(--color-ink)]">{selectedTemplate.name}</h3>
                    <span className={cn("badge mt-1", categoryColors[selectedTemplate.category])}>
                      {selectedTemplate.category.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" icon={<PiGear size={14} />}
                      onClick={() => {
                        if (!canUseWhatsApp) setUpgradeModal({ open: true, title: "WhatsApp Templates — Growth Feature", message: "Templates edit karne ke liye Growth plan (₹70/mo) upgrade karein.", recommendedPlan: "growth" });
                      }}
                    >Edit</Button>
                    <Button variant="primary" size="sm" icon={canUseWhatsApp ? <PiPaperPlaneTilt size={14} /> : <PiLockKey size={14} />}
                      onClick={() => {
                        if (!canUseWhatsApp) setUpgradeModal({ open: true, title: "WhatsApp Templates — Growth Feature", message: "WhatsApp templates use karne ke liye Growth plan (₹70/mo) upgrade karein.", recommendedPlan: "growth" });
                      }}
                    >Use Template</Button>
                  </div>
                </div>

                {/* Preview */}
                <div className="bg-[#e5ddd5] rounded-[var(--radius-md)] p-4 mb-4">
                  <div className="bg-white rounded-[10px] rounded-tl-[3px] p-3 max-w-xs shadow-sm">
                    <p className="text-sm text-[#1a1a1a] leading-relaxed whitespace-pre-line font-body">
                      {selectedTemplate.body}
                    </p>
                    <p className="text-[10px] text-[#8a8a8a] text-right mt-1">Preview</p>
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-heading font-600 uppercase tracking-wide text-[var(--color-ink-muted)] mb-2">Variables</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTemplate.variables.map((v) => (
                      <span key={v} className="badge badge-info font-mono">{"{{" + v + "}}"}</span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Automation Rules tab */}
      {activeTab === "Automation Rules" && (
        <div className="max-w-2xl">
          <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] divide-y divide-[var(--color-hairline)]">
            {[
              { trigger: "Fee overdue by 3 days", action: "Send Fee Reminder template via WhatsApp", active: true },
              { trigger: "Student absent", action: "Send Absent Alert to parent same day", active: true },
              { trigger: "Test result published", action: "Send Result Share template to parent", active: false },
              { trigger: "Lead in New Enquiry for 2+ days", action: "Assign follow-up task to counselor", active: true },
            ].map((rule, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <div className="bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-heading font-600 text-[var(--color-ink-secondary)] flex-shrink-0">
                    IF
                  </div>
                  <span className="text-sm text-[var(--color-ink)] truncate">{rule.trigger}</span>
                  <PiArrowRight size={14} className="text-[var(--color-gold-text)] flex-shrink-0" />
                  <div className="bg-[var(--color-gold-light)] border border-[rgba(182,134,60,0.2)] rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-heading font-600 text-[var(--color-gold-text)] flex-shrink-0">
                    THEN
                  </div>
                  <span className="text-sm text-[var(--color-ink-secondary)] truncate">{rule.action}</span>
                </div>
                <div
                  className={cn(
                    "w-9 h-5 rounded-full relative cursor-pointer transition-colors duration-200 flex-shrink-0",
                    rule.active ? "bg-[var(--color-success)]" : "bg-[var(--color-hairline-strong)]"
                  )}
                >
                  <div className={cn("absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all duration-200", rule.active ? "left-[18px]" : "left-0.5")} />
                </div>
              </div>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="mt-3" icon={<PiPlus size={14} />}>Add Rule</Button>
        </div>
      )}

      {activeTab === "Broadcast" && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-8 text-center">
          {!canUseBroadcast ? (
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
                <PiLockKey size={22} className="text-amber-700" />
              </div>
              <p className="font-heading font-700 text-sm text-[var(--color-ink)]">Bulk Broadcast — Pro Enterprise Feature</p>
              <p className="text-xs text-[var(--color-ink-muted)] max-w-sm mx-auto leading-relaxed">
                Bulk WhatsApp broadcast queue aur custom templates Pro Enterprise plan (₹100/mo) mein available hain.
              </p>
              <Button
                variant="primary"
                size="sm"
                className="mt-1"
                icon={<PiCrown size={14} />}
                onClick={() => setUpgradeModal({ open: true, title: "Bulk Broadcast — Pro Feature", message: "Bulk WhatsApp broadcast sirf Pro Enterprise plan (₹100/mo) mein available hai. Ek saath sabhi parents ko alerts bhejein.", recommendedPlan: "enterprise" })}
              >
                Upgrade to Pro
              </Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-[var(--color-ink-muted)]">Broadcast composer — select audience, template, preview, and send.</p>
              <Button variant="primary" size="sm" className="mt-3" icon={<PiPaperPlaneTilt size={14} />}>Start Broadcast</Button>
            </>
          )}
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
