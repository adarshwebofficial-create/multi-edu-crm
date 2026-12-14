"use client";
import React, { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/use-api";
import { StatCardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  PiShield, PiWarning, PiUser, PiClock, PiKey, PiEye,
  PiArrowLeft, PiCheckCircle, PiWarningCircle,
  PiMagnifyingGlass, PiArrowRight,
} from "react-icons/pi";
import { cn } from "@/lib/utils";

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin", institute_owner: "Institute Owner",
  admin: "Admin", counselor: "Counselor", teacher: "Teacher",
  accountant: "Accountant", student: "Student", parent: "Parent",
};

const formatINR = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);

export default function SuperAdminSecurityPage() {
  const { data, isLoading } = useApi("/api/super-admin/security");

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="h-7 w-64 bg-[var(--color-hairline)] rounded animate-pulse" />
          <div className="h-4 w-80 bg-[var(--color-hairline)] rounded animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-48 bg-[var(--color-hairline)] rounded animate-pulse" />
          <div className="h-48 bg-[var(--color-hairline)] rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data?.data) {
    return (
      <div className="text-center py-24">
        <p className="text-sm text-[var(--color-danger)]">Failed to load security data.</p>
      </div>
    );
  }

  const platform = data?.data?.platform;
  const activity = data?.data?.activity;
  const finance = data?.data?.finance;
  const security = data?.data?.security;
  const breakdowns = data?.data?.breakdowns;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading font-700 text-2xl text-[var(--color-ink)]">Security Center</h1>
          <p className="text-sm text-[var(--color-ink-secondary)] mt-1">Platform health, security monitoring, and compliance</p>
        </div>
        <Button variant="secondary" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => window.history.back()}>
          Back
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Users", val: platform.totalUsers, icon: PiUser, color: "text-[#2563EB]", bg: "bg-[#EFF6FF]" },
          { label: "Audit Logs", val: security.totalAuditLogs, sub: `${security.auditLogsLast24h} in 24h`, icon: PiShield, color: "text-[#D97706]", bg: "bg-[#FEF3C7]" },
          { label: "Total Collected", val: formatINR(finance.totalCollected), icon: PiKey, color: "text-[#16A34A]", bg: "bg-[#F0FDF4]" },
          { label: "Total Due", val: formatINR(finance.totalDue), icon: PiWarning, color: "text-[#DC2626]", bg: "bg-[#FEF2F2]" },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-heading font-600 text-[var(--color-ink-muted)] uppercase tracking-wider">{k.label}</span>
                <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center", k.bg, k.color)}><Icon size={20} /></div>
              </div>
              <p className="font-heading font-700 text-2xl text-[var(--color-ink)] font-mono">{k.val}</p>
              {k.sub && <p className="text-xs text-[var(--color-ink-muted)] mt-1">{k.sub}</p>}
            </div>
          );
        })}
      </div>

      {/* 24h Activity */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "New Users", val: activity.last24h.newUsers, icon: PiUser, color: "text-[#16A34A]" },
          { label: "New Students", val: activity.last24h.newStudents, icon: PiUser, color: "text-[#2563EB]" },
          { label: "New Leads", val: activity.last24h.newLeads, icon: PiUser, color: "text-[#9333EA]" },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-4 shadow-sm flex items-center gap-3">
              <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center bg-[var(--color-canvas)]", k.color)}>
                <Icon size={20} />
              </div>
              <div>
                <p className="font-heading font-700 text-xl text-[var(--color-ink)]">{k.val}</p>
                <p className="text-xs text-[var(--color-ink-muted)]">{k.label} (24h)</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Role Distribution */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 shadow-sm">
          <h2 className="font-heading font-700 text-sm text-[var(--color-ink)] uppercase tracking-wider mb-4">Role Distribution</h2>
          <div className="space-y-3">
            {Object.entries(breakdowns.roles || {}).sort(([,a]: any, [,b]: any) => b - a).map(([role, count]: [string, any]) => {
              const total = platform.totalUsers || 1;
              const pct = Math.round((count / total) * 100);
              return (
                <div key={role}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-heading font-600">{ROLE_LABELS[role] || role}</span>
                    <span className="font-mono text-[var(--color-ink-muted)]">{count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2 bg-[var(--color-canvas)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--color-primary)] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Institute Status */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 shadow-sm">
          <h2 className="font-heading font-700 text-sm text-[var(--color-ink)] uppercase tracking-wider mb-4">Institute Status</h2>
          <div className="space-y-3">
            {Object.entries(breakdowns.institutes || {}).sort(([,a]: any, [,b]: any) => b - a).map(([status, count]: [string, any]) => {
              const total = platform.totalInstitutes || 1;
              const pct = Math.round((count / total) * 100);
              return (
                <div key={status}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-heading font-600 capitalize">{status}</span>
                    <span className="font-mono text-[var(--color-ink-muted)]">{count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2 bg-[var(--color-canvas)] rounded-full overflow-hidden">
                    <div className={cn("h-full rounded-full", status === "active" ? "bg-[var(--color-success)]" : "bg-[var(--color-danger)]")} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Weekly Trend */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded-[var(--radius-md)] p-5 shadow-sm">
        <h2 className="font-heading font-700 text-sm text-[var(--color-ink)] uppercase tracking-wider mb-4">Weekly Growth (Last 7 Days)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: "New Users", val: activity.last7d.newUsers, color: "text-[#2563EB]" },
            { label: "New Students", val: activity.last7d.newStudents, color: "text-[#16A34A]" },
            { label: "New Institutes", val: activity.last7d.newInstitutes, color: "text-[#9333EA]" },
          ].map((k) => (
            <div key={k.label} className="text-center p-4 bg-[var(--color-canvas)] rounded-lg">
              <p className={cn("font-heading font-700 text-3xl", k.color)}>{k.val}</p>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1">{k.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
