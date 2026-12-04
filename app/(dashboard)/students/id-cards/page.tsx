"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { UpgradePlanModal } from "@/components/billing/UpgradePlanModal";
import { hasPlanFeature } from "@/lib/plans";
import {
  PiPrinter,
  PiQrCode,
  PiMagnifyingGlass,
  PiArrowsClockwise,
  PiIdentificationCard,
  PiLockKey,
  PiBuildings,
  PiArrowLeft,
  PiCheckSquare,
  PiSquare,
} from "react-icons/pi";

interface StudentCardItem {
  id: string;
  name: string;
  admissionNumber: string;
  phone: string;
  guardianPhone?: string;
  photoUrl?: string;
  dateOfBirth?: string;
  batchName?: string;
  address?: string;
}

export default function StudentIdCardsPage() {
  const router = useRouter();
  const { user, hydrated, loading: authLoading } = useAuth();

  const [students, setStudents] = useState<StudentCardItem[]>([]);
  const [batches, setBatches] = useState<{ id: string; name: string }[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Plan gating — strictly Pro Enterprise (₹100/mo) only
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const canUseIdCards = hasPlanFeature(
    user?.subscriptionPlan,
    user?.subscriptionStatus,
    user?.subscriptionExpiresAt,
    "idCardGenerator"
  );

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [studentsRes, batchesRes] = await Promise.all([
          fetch("/api/students?limit=200"),
          fetch("/api/batches"),
        ]);
        const sJson = await studentsRes.json();
        const bJson = await batchesRes.json();

        if (sJson.success && sJson.data?.data) {
          const list: StudentCardItem[] = sJson.data.data.map((s: any) => ({
            id: s.id,
            name: `${s.firstName || ""} ${s.lastName || ""}`.trim() || "Student",
            admissionNumber: s.admissionNumber || "ADM-001",
            phone: s.phone || "",
            guardianPhone: s.guardianPhone || "",
            photoUrl: s.photoUrl || s.avatarUrl || null,
            dateOfBirth: s.dateOfBirth || null,
            batchName: s.batches?.[0]?.name || "General Batch",
            address: s.address || "",
          }));
          setStudents(list);
          setSelectedIds(new Set(list.map((item) => item.id)));
        }

        if (bJson.success && bJson.data?.data) {
          setBatches(bJson.data.data.map((b: any) => ({ id: b.id, name: b.name })));
        }
      } catch {
        // silent fail
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchesSearch =
        search === "" ||
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.admissionNumber.toLowerCase().includes(search.toLowerCase());
      const matchesBatch = selectedBatch === "all" || s.batchName === selectedBatch;
      return matchesSearch && matchesBatch;
    });
  }, [students, search, selectedBatch]);

  function toggleSelectAll() {
    if (selectedIds.size === filteredStudents.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredStudents.map((s) => s.id)));
    }
  }

  function toggleStudent(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  }

  function handlePrint() {
    if (!canUseIdCards) {
      setUpgradeModalOpen(true);
      return;
    }
    window.print();
  }

  return (
    <div className="space-y-6">
      {/* Non-Printable Header Toolbar */}
      <div className="print:hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/students")}
              className="p-2 border border-[#CBD5E1] rounded-xl hover:bg-white text-[#64748B] hover:text-[#0F172A] transition-colors"
              title="Back to Students"
            >
              <PiArrowLeft size={16} />
            </button>
            <div>
              <h1 className="font-heading font-800 text-xl sm:text-2xl text-[#0F172A] tracking-tight">
                Student ID Card Generator
              </h1>
              <p className="text-xs text-[#64748B] mt-0.5">
                Generate and bulk print standard plastic/paper ID cards with QR verification codes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!canUseIdCards && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-heading font-700">
                <PiLockKey size={14} />
                <span>Pro Plan Feature</span>
              </span>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={handlePrint}
              disabled={selectedIds.size === 0}
              icon={<PiPrinter size={16} />}
              className="bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-heading font-700 shadow-xs"
            >
              Print Selected ID Cards ({selectedIds.size})
            </Button>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#94A3B8]">
              <PiMagnifyingGlass size={16} />
            </div>
            <input
              type="text"
              placeholder="Search by student name or roll number…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 !pl-9 pr-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#1E40AF]"
            />
          </div>

          <div className="w-full sm:w-64">
            <select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#1E40AF]"
            >
              <option value="all">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={toggleSelectAll}
            className="flex items-center gap-1.5 px-3.5 h-9 bg-white border border-[#CBD5E1] hover:border-[#1E40AF] text-[#475569] hover:text-[#0F172A] rounded-xl text-xs font-heading font-600 transition-colors whitespace-nowrap"
          >
            {selectedIds.size === filteredStudents.length && filteredStudents.length > 0 ? (
              <>
                <PiCheckSquare size={16} className="text-[#1E40AF]" />
                <span>Deselect All</span>
              </>
            ) : (
              <>
                <PiSquare size={16} />
                <span>Select All ({filteredStudents.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ID Cards Sheet Grid (Print Ready) */}
      {loading ? (
        <div className="p-12 text-center text-xs text-[#64748B]">
          <div className="w-8 h-8 rounded-full border-2 border-[#1E40AF] border-t-transparent animate-spin mx-auto mb-2" />
          Loading ID cards…
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="p-12 bg-white border border-[#CBD5E1] rounded-2xl text-center text-xs text-[#64748B]">
          No students found matching your criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 print:grid-cols-2 print:gap-4 print:p-0">
          {filteredStudents.map((s) => {
            const isSelected = selectedIds.has(s.id);
            if (!isSelected && typeof window !== "undefined" && window.matchMedia("print").matches) {
              return null;
            }

            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=100x100&margin=2&data=${encodeURIComponent(
              `EXPECTO-VERIFIED:${s.admissionNumber}:${s.name}:${user?.instituteName || ""}`
            )}`;

            return (
              <div
                key={s.id}
                onClick={() => toggleStudent(s.id)}
                className={cn(
                  "relative bg-white border-2 rounded-2xl overflow-hidden shadow-xs cursor-pointer select-none transition-all print:cursor-default print:shadow-none print:break-inside-avoid",
                  isSelected
                    ? "border-[#1E40AF] ring-2 ring-[#1E40AF]/20"
                    : "border-[#E2E8F0] opacity-50 hover:opacity-80"
                )}
                style={{ width: "100%", maxWidth: "340px", margin: "0 auto" }}
              >
                {/* Select Checkbox (Hidden on Print) */}
                <div className="print:hidden absolute top-2 right-2 z-10">
                  <div
                    className={cn(
                      "w-5 h-5 rounded-md border flex items-center justify-center transition-colors shadow-2xs",
                      isSelected ? "bg-[#1E40AF] border-[#1E40AF] text-white" : "bg-white border-[#CBD5E1]"
                    )}
                  >
                    {isSelected && <PiCheckSquare size={13} />}
                  </div>
                </div>

                {/* Card Header */}
                <div className="bg-[#0F172A] text-white p-3.5 text-center border-b border-[#334155]">
                  <div className="flex items-center justify-center gap-2 mb-1">
                    {user?.instituteLogo ? (
                      <img
                        src={user.instituteLogo}
                        alt="Logo"
                        className="w-5 h-5 object-contain rounded"
                      />
                    ) : (
                      <PiBuildings size={16} className="text-[#38BDF8]" />
                    )}
                    <h3 className="font-heading font-800 text-xs uppercase tracking-wider text-white truncate max-w-[220px]">
                      {user?.instituteName || "ACADEMY OF EXCELLENCE"}
                    </h3>
                  </div>
                  <p className="text-[9px] font-mono text-slate-400 uppercase tracking-widest">
                    Official Student Identity Card
                  </p>
                </div>

                {/* Card Body */}
                <div className="p-4 space-y-3 bg-white">
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-xl bg-[#F1F5F9] border-2 border-[#E2E8F0] overflow-hidden flex items-center justify-center flex-shrink-0">
                      {s.photoUrl ? (
                        <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="font-heading font-800 text-sm text-[#94A3B8]">
                          {s.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h4 className="font-heading font-800 text-sm text-[#0F172A] leading-tight truncate">
                        {s.name}
                      </h4>
                      <p className="font-mono text-xs font-bold text-[#1E40AF] mt-0.5">
                        Roll: {s.admissionNumber}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[10px] font-heading font-600 text-[#475569] truncate max-w-full">
                        {s.batchName}
                      </span>
                    </div>
                  </div>

                  {/* Student Details Grid */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F1F5F9] text-[10px]">
                    <div>
                      <span className="text-[#94A3B8] block">Student Phone:</span>
                      <span className="font-mono font-medium text-[#0F172A]">{s.phone || "—"}</span>
                    </div>
                    <div>
                      <span className="text-[#94A3B8] block">Emergency:</span>
                      <span className="font-mono font-medium text-[#0F172A]">{s.guardianPhone || "—"}</span>
                    </div>
                  </div>

                  {/* QR Code Verification Footer */}
                  <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between">
                    <div className="text-[9px] text-[#64748B] leading-tight">
                      <p className="font-semibold text-[#0F172A]">Expecto Verified</p>
                      <p>Scan to verify authenticity</p>
                    </div>
                    <div className="w-10 h-10 border border-[#E2E8F0] p-0.5 rounded bg-white flex-shrink-0">
                      <img src={qrUrl} alt="QR Code" className="w-full h-full object-contain" />
                    </div>
                  </div>
                </div>

                {/* Card Footer Banner */}
                <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-3 py-1.5 text-center text-[8px] font-mono text-[#94A3B8] uppercase">
                  Valid for Current Academic Session
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upgrade Plan Modal */}
      <UpgradePlanModal
        isOpen={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        title="Unlock Student ID Card Printing"
        message="Printing official student ID cards with photos and QR codes is an exclusive feature of the Pro Enterprise plan (₹100/mo). Upgrade now to generate unlimited ID cards for all your students."
        recommendedPlan="enterprise"
      />
    </div>
  );
}
