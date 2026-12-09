"use client";

import React from "react";
import Link from "next/link";
import { useApi } from "@/hooks/use-api";
import {
  PiBuildings,
  PiUsersThree,
  PiShield,
  PiKey,
  PiCurrencyInr,
  PiFolderOpen,
  PiArrowRight,
  PiSpinner,
} from "react-icons/pi";
import { cn } from "@/lib/utils";

export default function SuperAdminOverviewPage() {
  const { data, isLoading } = useApi("/api/super-admin/stats?include=security");

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-48 bg-[var(--color-hairline)] rounded animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-4 animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded animate-pulse" />
      </div>
    );
  }

  const stats = data?.data?.stats;
  const recentInstitutes = data?.data?.recentInstitutes || [];
  const sec = data?.data?.security || {};

  if (!stats) {
    return (
      <div className="p-8 text-center bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded text-xs text-red-600 font-mono">
        Failed to load platform operational statistics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--color-hairline)] pb-4">
        <div>
          <h1 className="font-heading font-700 text-xl text-[var(--color-ink)]">Platform Infrastructure Overview</h1>
          <p className="text-xs text-[var(--color-ink-muted)] font-mono mt-0.5">Global operations across multi-tenant coaching instances</p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/super-admin/payments"
            className="px-3 py-1.5 bg-[var(--color-ink)] hover:opacity-90 text-white rounded font-medium transition-colors inline-flex items-center gap-1.5"
          >
            <PiCurrencyInr size={14} />
            <span>Manage Payments &amp; Discounts</span>
          </Link>
        </div>
      </div>

      {/* ── High-Density Core Platform Metrics ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-4">
          <span className="text-[11px] font-mono uppercase text-[var(--color-ink-muted)] block">Total Institutes</span>
          <p className="font-mono font-bold text-2xl text-[var(--color-ink)] mt-1">{stats.totalInstitutes}</p>
          <span className="text-[11px] font-mono text-emerald-700 block mt-0.5">{stats.activeInstitutes} active tenant(s)</span>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-4">
          <span className="text-[11px] font-mono uppercase text-[var(--color-ink-muted)] block">Total Students</span>
          <p className="font-mono font-bold text-2xl text-[var(--color-ink)] mt-1">{stats.totalStudents}</p>
          <span className="text-[11px] font-mono text-[var(--color-ink-muted)] block mt-0.5">Enrolled across batches</span>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-4">
          <span className="text-[11px] font-mono uppercase text-[var(--color-ink-muted)] block">Active Batches</span>
          <p className="font-mono font-bold text-2xl text-[var(--color-ink)] mt-1">{stats.totalBatches}</p>
          <span className="text-[11px] font-mono text-[var(--color-ink-muted)] block mt-0.5">Courses running</span>
        </div>

        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-4">
          <span className="text-[11px] font-mono uppercase text-[var(--color-ink-muted)] block">Platform Users</span>
          <p className="font-mono font-bold text-2xl text-[var(--color-ink)] mt-1">{stats.totalUsers}</p>
          <span className="text-[11px] font-mono text-[var(--color-ink-muted)] block mt-0.5">All administrative roles</span>
        </div>
      </div>

      {/* ── Quick Command Jumps (Strict Enterprise) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {[
          { label: "Payments & Discounts", sub: "Verify UTRs & manage promo codes", href: "/super-admin/payments", icon: PiCurrencyInr },
          { label: "Institutes Directory", sub: "Inspect & manage tenant workspaces", href: "/super-admin/institutes", icon: PiBuildings },
          { label: "Audit Log Records", sub: "Inspect compliance and auth trails", href: "/super-admin/audit", icon: PiShield },
          { label: "Security & Keys", sub: "Platform encryption and session gate", href: "/super-admin/security", icon: PiKey },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="bg-[var(--color-surface)] border border-[var(--color-hairline)] hover:border-[var(--color-hairline-strong)] rounded p-3.5 transition-colors group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-[var(--color-ink-secondary)] mb-1.5">
                  <Icon size={16} />
                  <PiArrowRight size={13} className="text-[var(--color-ink-muted)] group-hover:text-[var(--color-ink)] transition-colors" />
                </div>
                <p className="font-heading font-600 text-xs text-[var(--color-ink)] leading-tight">{item.label}</p>
                <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5 leading-snug">{item.sub}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* ── Recent Institutes Provisioned (Tabular View) ── */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--color-hairline)] flex items-center justify-between">
          <div>
            <h2 className="font-heading font-700 text-xs text-[var(--color-ink)] uppercase tracking-wider">Recent Institutes Provisioned</h2>
          </div>
          <Link
            href="/super-admin/institutes"
            className="text-xs font-mono text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] hover:underline"
          >
            View all ({stats.totalInstitutes}) →
          </Link>
        </div>

        {recentInstitutes.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--color-ink-muted)] font-mono">No institutes provisioned yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--color-canvas)] border-b border-[var(--color-hairline)] font-mono uppercase text-[11px] text-[var(--color-ink-secondary)]">
                <tr>
                  <th className="p-3">Institute Name</th>
                  <th className="p-3">Slug Identifier</th>
                  <th className="p-3">Onboarding</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-hairline)] font-mono">
                {recentInstitutes.map((inst: any) => (
                  <tr key={inst._id} className="hover:bg-[var(--color-canvas)]">
                    <td className="p-3 font-sans font-medium text-[var(--color-ink)]">{inst.name}</td>
                    <td className="p-3 text-[var(--color-ink-muted)]">{inst.slug}</td>
                    <td className="p-3">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-semibold border",
                          inst.onboardingCompleted
                            ? "bg-[var(--color-canvas)] text-[var(--color-ink-secondary)] border-[var(--color-hairline)]"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        )}
                      >
                        {inst.onboardingCompleted ? "Complete" : "Pending"}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] uppercase font-semibold border",
                          inst.status === "active"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-red-50 text-red-700 border-red-200"
                        )}
                      >
                        {inst.status}
                      </span>
                    </td>
                    <td className="p-3 text-[var(--color-ink-muted)]">
                      {new Date(inst.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-3 text-right font-sans">
                      <Link
                        href={`/super-admin/institutes`}
                        className="text-xs text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] hover:underline"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Operational Security Summary ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-3.5">
          <span className="font-mono text-[11px] text-[var(--color-ink-muted)] uppercase block">New Users (Last 24h)</span>
          <p className="font-mono font-bold text-xl text-[var(--color-ink)] mt-1">{sec.newUsers24h || 0}</p>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-3.5">
          <span className="font-mono text-[11px] text-[var(--color-ink-muted)] uppercase block">Audit Trail Events (24h)</span>
          <p className="font-mono font-bold text-xl text-[var(--color-ink)] mt-1">{sec.auditEvents24h || 0}</p>
        </div>
        <div className="bg-[var(--color-surface)] border border-[var(--color-hairline)] rounded p-3.5">
          <span className="font-mono text-[11px] text-[var(--color-ink-muted)] uppercase block">Security Gate</span>
          <p className="font-mono font-medium text-emerald-700 mt-1">Enforced (HMAC + Argon2id)</p>
        </div>
      </div>
    </div>
  );
}
