"use client";
import React from "react";
import Link from "next/link";
import { KpiCard } from "@/components/shared/KpiCard";
import { Button } from "@/components/ui/button";
import { StatCardSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/hooks/use-api";
import { StorageWidget } from "@/components/dashboard/StorageWidget";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { LeadFunnelChart } from "@/components/charts/LeadFunnelChart";
import {
  PiArrowRight, PiCalendarBlank,
  PiCurrencyInr, PiUsers,
} from "react-icons/pi";

const FUNNEL_COLORS = ["#007AFF", "#34C759", "#FF9500", "#AF52DE", "#FF3B30", "#5AC8FA"];

interface DashboardStats {
  totalStudents: number;
  activeStudents: number;
  totalBatches: number;
  activeBatches: number;
  feeStats: {
    totalCollected: number;
    totalDue: number;
    defaultersCount: number;
  };
  leadsStats: {
    totalLeads: number;
    newEnquiries: number;
    conversionRate: number;
  };
  todayAttendancePercent: number;
  upcomingExams: Array<{
    id: string;
    title: string;
    subject: string;
    examDate: string;
    batchName: string;
    totalMarks: number;
  }>;
  revenueChart: Array<{ month: string; revenue: number; collected: number; pending: number }>;
  leadFunnel: Array<{ stage: string; count: number }>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data: json, isLoading } = useApi("/api/dashboard/stats");
  const stats = json?.data as DashboardStats | undefined;

  const totalCollected = stats?.feeStats?.totalCollected || 0;
  const totalDue = stats?.feeStats?.totalDue || 0;
  const totalBilled = totalCollected + totalDue;
  const collectionPct = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  return (
    <div className="max-w-[1400px] mx-auto animate-fade-in">
      {/* Authenticated context header */}
      <div className="flex items-center justify-between mb-5 sm:mb-7">
        <div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] tracking-[-0.028em] text-[var(--color-ink)] leading-tight">
            Welcome back, {user?.name?.split(/\s+/)[0] ?? "there"}
          </h1>
          <p className="text-xs sm:text-[13.5px] text-[var(--color-ink-muted)] mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="font-500 text-[var(--color-ink-secondary)]">{user?.instituteName ?? "Your Institute"}</span>
            {user?.roleLabel && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-heading font-600 bg-[#007AFF]/10 text-[#007AFF]">
                {user.roleLabel}
              </span>
            )}
            <span className="text-black/20">·</span>
            <span>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/students">
            <Button variant="primary" size="sm" icon={<PiArrowRight size={14} />} iconPosition="right">
              View Students
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Top KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiCard
              label="Active Students"
              value={stats?.activeStudents ?? 0}
              description={`of ${stats?.totalStudents ?? 0} total`}
              link="/students"
            />
            <KpiCard
              label="Collection Rate"
              value={collectionPct}
              suffix="%"
              description={`₹${(totalCollected / 100000).toFixed(2)}L collected`}
              link="/fees"
            />
            <KpiCard
              label="Active Batches"
              value={stats?.activeBatches ?? 0}
              description={`${stats?.totalBatches ?? 0} total batches`}
              link="/batches"
            />
            <KpiCard
              label="Today Attendance"
              value={stats?.todayAttendancePercent ?? 0}
              suffix="%"
              description="across active classes"
              link="/attendance"
            />
          </div>

          {/* Main Bento Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Fee Overview Card */}
            <div className="lg:col-span-8 apple-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[10px] bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center">
                    <PiCurrencyInr size={17} />
                  </span>
                  <h3 className="font-heading font-600 text-[17px] text-[var(--color-ink)]">Revenue & Collection Health</h3>
                </div>
                <Link href="/fees" className="text-xs text-[#007AFF] font-heading font-600 hover:underline flex items-center gap-1">
                  Manage Fees <PiArrowRight size={12} />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-black/[0.025] rounded-[14px] border border-black/[0.04] mb-4">
                <div>
                  <p className="text-[11px] font-heading font-600 uppercase tracking-wider text-[#86868B]">Total Revenue</p>
                  <p className="font-mono font-700 text-2xl text-[var(--color-success)] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    ₹{totalCollected.toLocaleString("en-IN")}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-heading font-600 uppercase tracking-wider text-[#86868B]">Outstanding Dues</p>
                  <p className="font-mono font-700 text-2xl text-[var(--color-danger)] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    ₹{totalDue.toLocaleString("en-IN")}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-heading font-600 uppercase tracking-wider text-[#86868B]">Defaulters</p>
                  <p className="font-mono font-700 text-2xl text-[var(--color-ink)] mt-1" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {stats?.feeStats?.defaultersCount ?? 0}
                  </p>
                  <p className="text-[13px] text-[var(--color-ink-muted)]">Students</p>
                </div>
              </div>

              {/* Revenue Chart */}
              {(stats?.revenueChart?.length ?? 0) > 0 ? (
                <div className="mb-4">
                  <p className="text-[11px] font-heading font-600 uppercase tracking-wider text-[#86868B] mb-2">Monthly Revenue (last 6 months)</p>
                  <RevenueChart data={stats!.revenueChart} />
                </div>
              ) : null}

              {/* Progress bar */}
              <div>
                <div className="flex justify-between text-xs mb-1.5 font-heading font-500">
                  <span className="text-[var(--color-ink-secondary)]">Overall Fee Recovery</span>
                  <span className="font-mono text-[var(--color-ink)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{collectionPct}% recovered</span>
                </div>
                <div className="w-full h-2.5 bg-[var(--color-canvas)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ 
                      width: `${collectionPct}%`,
                      background: collectionPct > 80 ? 'linear-gradient(90deg, #007AFF 0%, #00C7BE 100%)' : '#007AFF'
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Leads Quick Funnel */}
            <div className="lg:col-span-4 apple-card p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-[10px] bg-[#AF52DE]/12 text-[#AF52DE] flex items-center justify-center">
                      <PiUsers size={17} />
                    </span>
                    <h3 className="font-heading font-600 text-[16px] text-[var(--color-ink)]">Leads Pipeline</h3>
                  </div>
                  <Link href="/leads" className="text-xs text-[#007AFF] font-heading font-600 hover:underline flex items-center gap-1">
                    Pipeline <PiArrowRight size={12} />
                  </Link>
                </div>

                {(stats?.leadFunnel?.length ?? 0) > 0 ? (
                  <LeadFunnelChart
                    data={stats!.leadFunnel.map((item, i) => ({
                      stage: item.stage,
                      count: item.count,
                      color: FUNNEL_COLORS[i % FUNNEL_COLORS.length],
                    }))}
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center py-2 border-b border-[var(--color-hairline)] text-xs">
                      <span className="text-[var(--color-ink-secondary)]">Total Enquiries</span>
                      <span className="font-mono font-600 text-[var(--color-ink)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.leadsStats?.totalLeads ?? 0}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-[var(--color-hairline)] text-xs">
                      <span className="text-[var(--color-ink-secondary)]">Enrolled as Students</span>
                      <span className="font-mono font-600 text-[var(--color-success)]" style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.activeStudents ?? 0}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 text-xs">
                      <span className="text-[var(--color-ink-secondary)]">Conversion Rate</span>
                      <span className="font-mono font-600 text-[#007AFF]" style={{ fontVariantNumeric: 'tabular-nums' }}>{stats?.leadsStats?.conversionRate ?? 0}%</span>
                    </div>
                  </div>
                )}
              </div>

              <Link href="/leads" className="mt-4">
                <Button variant="secondary" size="sm" className="w-full">
                  Add New Lead
                </Button>
              </Link>
            </div>
          </div>

          {/* Upcoming Tests & Exams Row */}
          <div className="apple-card p-6">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-[10px] bg-[#FF9500]/12 text-[#FF9500] flex items-center justify-center">
                  <PiCalendarBlank size={17} />
                </span>
                <h3 className="font-heading font-600 text-[16px] text-[var(--color-ink)]">Recent & Upcoming Tests</h3>
              </div>
              <Link href="/exams" className="text-xs text-[#007AFF] font-heading font-600 hover:underline flex items-center gap-1">
                View All Tests <PiArrowRight size={12} />
              </Link>
            </div>

            {(!stats?.upcomingExams || stats.upcomingExams.length === 0) ? (
              <div className="py-8 text-center text-xs text-[var(--color-ink-muted)]">
                No tests scheduled yet. Click &quot;View All Tests&quot; to schedule periodic evaluations.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stats.upcomingExams.map((e) => (
                  <div
                    key={e.id}
                    className="p-3 bg-[var(--color-canvas)] border border-[var(--color-hairline)] rounded-[var(--radius-sm)] flex justify-between items-center transition-all duration-150 hover:scale-[1.02]"
                  >
                    <div>
                      <p className="font-heading font-600 text-xs text-[var(--color-ink)]">{e.title}</p>
                      <p className="text-[11px] text-[var(--color-ink-muted)]">
                        {e.batchName} • {e.subject}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#007AFF] font-600" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {e.totalMarks}M
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Storage Usage Widget */}
          <StorageWidget />
        </div>
      )}
    </div>
  );
}
