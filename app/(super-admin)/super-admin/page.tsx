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
        <div className="h-6 w-48 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded p-4 animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded animate-pulse" />
      </div>
    );
  }

  const stats = data?.data?.stats;
  const recentInstitutes = data?.data?.recentInstitutes || [];
  const sec = data?.data?.security || {};

  if (!stats) {
    return (
      <div className="p-8 text-center bg-white border border-slate-200 rounded text-xs text-red-600 font-mono">
        Failed to load platform operational statistics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-heading font-700 text-xl text-slate-900">Platform Infrastructure Overview</h1>
          <p className="text-xs text-slate-500 font-mono mt-0.5">Global operations across multi-tenant coaching instances</p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/super-admin/payments"
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded font-medium transition-colors inline-flex items-center gap-1.5"
          >
            <PiCurrencyInr size={14} />
            <span>Manage Payments & Discounts</span>
          </Link>
        </div>
      </div>

      {/* ── High-Density Core Platform Metrics ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded p-4">
          <span className="text-[11px] font-mono uppercase text-slate-500 block">Total Institutes</span>
          <p className="font-mono font-bold text-2xl text-slate-900 mt-1">{stats.totalInstitutes}</p>
          <span className="text-[11px] font-mono text-emerald-700 block mt-0.5">{stats.activeInstitutes} active tenant(s)</span>
        </div>

        <div className="bg-white border border-slate-200 rounded p-4">
          <span className="text-[11px] font-mono uppercase text-slate-500 block">Total Students</span>
          <p className="font-mono font-bold text-2xl text-slate-900 mt-1">{stats.totalStudents}</p>
          <span className="text-[11px] font-mono text-slate-400 block mt-0.5">Enrolled across batches</span>
        </div>

        <div className="bg-white border border-slate-200 rounded p-4">
          <span className="text-[11px] font-mono uppercase text-slate-500 block">Active Batches</span>
          <p className="font-mono font-bold text-2xl text-slate-900 mt-1">{stats.totalBatches}</p>
          <span className="text-[11px] font-mono text-slate-400 block mt-0.5">Courses running</span>
        </div>

        <div className="bg-white border border-slate-200 rounded p-4">
          <span className="text-[11px] font-mono uppercase text-slate-500 block">Platform Users</span>
          <p className="font-mono font-bold text-2xl text-slate-900 mt-1">{stats.totalUsers}</p>
          <span className="text-[11px] font-mono text-slate-400 block mt-0.5">All administrative roles</span>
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
              className="bg-white border border-slate-200 hover:border-slate-300 rounded p-3.5 transition-colors group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-slate-700 mb-1.5">
                  <Icon size={16} />
                  <PiArrowRight size={13} className="text-slate-400 group-hover:text-slate-700 transition-colors" />
                </div>
                <p className="font-heading font-600 text-xs text-slate-900 leading-tight">{item.label}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.sub}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* ── Recent Institutes Provisioned (Tabular View) ── */}
      <div className="bg-white border border-slate-200 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-heading font-700 text-xs text-slate-900 uppercase tracking-wider">Recent Institutes Provisioned</h2>
          </div>
          <Link
            href="/super-admin/institutes"
            className="text-xs font-mono text-slate-600 hover:text-slate-900 hover:underline"
          >
            View all ({stats.totalInstitutes}) →
          </Link>
        </div>

        {recentInstitutes.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 font-mono">No institutes provisioned yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 font-mono uppercase text-[11px] text-slate-600">
                <tr>
                  <th className="p-3">Institute Name</th>
                  <th className="p-3">Slug Identifier</th>
                  <th className="p-3">Onboarding</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {recentInstitutes.map((inst: any) => (
                  <tr key={inst._id} className="hover:bg-slate-50/60">
                    <td className="p-3 font-sans font-medium text-slate-900">{inst.name}</td>
                    <td className="p-3 text-slate-500">{inst.slug}</td>
                    <td className="p-3">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-semibold border",
                          inst.onboardingCompleted
                            ? "bg-slate-100 text-slate-700 border-slate-200"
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
                    <td className="p-3 text-slate-400">
                      {new Date(inst.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="p-3 text-right font-sans">
                      <Link
                        href={`/super-admin/institutes`}
                        className="text-xs text-slate-600 hover:text-slate-900 hover:underline"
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
        <div className="bg-white border border-slate-200 rounded p-3.5">
          <span className="font-mono text-[11px] text-slate-500 uppercase block">New Users (Last 24h)</span>
          <p className="font-mono font-bold text-xl text-slate-900 mt-1">{sec.newUsers24h || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded p-3.5">
          <span className="font-mono text-[11px] text-slate-500 uppercase block">Audit Trail Events (24h)</span>
          <p className="font-mono font-bold text-xl text-slate-900 mt-1">{sec.auditEvents24h || 0}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded p-3.5">
          <span className="font-mono text-[11px] text-slate-500 uppercase block">Security Gate</span>
          <p className="font-mono font-medium text-emerald-700 mt-1">Enforced (HMAC + Argon2id)</p>
        </div>
      </div>
    </div>
  );
}
