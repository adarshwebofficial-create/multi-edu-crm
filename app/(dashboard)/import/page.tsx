"use client";

import React, { useState, useRef, useCallback } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import * as Progress from "@radix-ui/react-progress";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PiUploadSimple,
  PiDownloadSimple,
  PiWhatsappLogo,
  PiCamera,
  PiCheckCircle,
  PiXCircle,
  PiWarning,
  PiSpinner,
  PiFileCsv,
  PiStudentDuotone,
  PiArrowRight,
  PiArrowLeft,
  PiCheck,
  PiX,
  PiTrash,
} from "react-icons/pi";
import { parseCSV, detectColumnMapping } from "./csv-parser";
import type { ImportStudentRow, ColumnMapping, ImportResult } from "./types";

// ─── Canonical field display labels ──────────────────────────────────────────
const FIELD_LABELS: Record<string, string> = {
  firstName: "First Name",
  lastName: "Last Name",
  phone: "Phone",
  email: "Email",
  guardianName: "Guardian Name",
  guardianPhone: "Guardian Phone",
  admissionNumber: "Admission No.",
  batchName: "Batch Name",
  courseName: "Course / Stream",
  totalFees: "Total Fees",
  paidAmount: "Paid Amount",
  address: "Address",
};

const CANONICAL_FIELDS = Object.keys(FIELD_LABELS);

// ─── Helper ───────────────────────────────────────────────────────────────────
function cls(...args: Array<string | false | null | undefined>): string {
  return args.filter(Boolean).join(" ");
}

// ═══════════════════════════════════════════════════════════════════════════════
//  CSV Import Tab
// ═══════════════════════════════════════════════════════════════════════════════
interface CsvRow extends ImportStudentRow {
  _rawIndex: number;
  _errors: string[];
}

function CsvImportTab() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [xlsxWarning, setXlsxWarning] = useState(false);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 1 — file handling
  const handleFile = useCallback((file: File) => {
    setXlsxWarning(false);
    setImportError(null);
    if (file.name.toLowerCase().endsWith(".xlsx")) {
      setXlsxWarning(true);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = (e.target?.result as string) || "";
      const parsed = parseCSV(text);
      if (parsed.length < 2) {
        setImportError("CSV file appears empty or has only headers.");
        return;
      }
      const hdrs = parsed[0];
      const dataRows = parsed.slice(1);
      setHeaders(hdrs);
      setRawRows(dataRows);
      setMapping(detectColumnMapping(hdrs));
      setStep(2);
    };
    reader.onerror = () => setImportError("Could not read file. Please try again.");
    reader.readAsText(file, "UTF-8");
  }, []);

  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  }

  function onDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }
  function onDragLeave() {
    setIsDragging(false);
  }
  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  // Step 2 — column mapping
  function updateMapping(header: string, value: string) {
    setMapping((prev) => ({ ...prev, [header]: value }));
  }

  function proceedToValidate() {
    // Build rows from raw CSV data using the column mapping
    const built: CsvRow[] = rawRows.map((raw, idx) => {
      const row: ImportStudentRow = {};
      headers.forEach((hdr, colIdx) => {
        const field = mapping[hdr];
        if (field && field in FIELD_LABELS) {
          (row as Record<string, string>)[field] = raw[colIdx]?.trim() ?? "";
        }
      });

      const errors: string[] = [];
      if (!row.firstName?.trim()) errors.push("First Name is required");
      if (!row.phone?.trim() && !row.email?.trim()) errors.push("Email ya phone number zaroori hai");

      return { ...row, _rawIndex: idx, _errors: errors };
    });

    // Flag duplicate admission numbers within this file
    const admCounts: Record<string, number[]> = {};
    built.forEach((r, i) => {
      const adm = r.admissionNumber?.trim();
      if (adm) {
        if (!admCounts[adm]) admCounts[adm] = [];
        admCounts[adm].push(i);
      }
    });
    Object.values(admCounts).forEach((indices) => {
      if (indices.length > 1) {
        indices.forEach((i) => {
          built[i]._errors.push(
            `Duplicate admission number "${built[i].admissionNumber}" in this file`
          );
        });
      }
    });

    setRows(built);
    setStep(3);
  }

  // Step 3 — inline editing
  function updateCell(rowIndex: number, field: keyof ImportStudentRow, value: string) {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIndex) return r;
        const updated = { ...r, [field]: value };
        // Re-validate
        const errors: string[] = [];
        if (!updated.firstName?.trim()) errors.push("First Name is required");
        if (!updated.phone?.trim() && !updated.email?.trim()) errors.push("Email ya phone number zaroori hai");
        return { ...updated, _errors: errors };
      })
    );
  }

  // Step 4 — import
  async function handleImport() {
    const validRows = rows.filter((r) => r._errors.length === 0);
    if (validRows.length === 0) {
      setImportError("No valid rows to import.");
      return;
    }
    setImporting(true);
    setProgress(10);
    setImportError(null);

    // Animate progress
    const interval = setInterval(() => {
      setProgress((p) => Math.min(p + 8, 85));
    }, 300);

    try {
      const payload = validRows.map(({ _rawIndex: _r, _errors: _e, ...rest }) => rest);
      const res = await fetch("/api/import/students", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: payload }),
      });
      clearInterval(interval);
      setProgress(100);
      const json = await res.json();
      if (!res.ok) {
        setImportError(json.error?.message || "Import failed. Please try again.");
        setImporting(false);
        return;
      }
      setResult(json.data as ImportResult);
      setStep(4);
    } catch {
      clearInterval(interval);
      setImportError("Network error. Please try again.");
    } finally {
      setImporting(false);
    }
  }

  function resetWizard() {
    setStep(1);
    setRawRows([]);
    setHeaders([]);
    setMapping({});
    setRows([]);
    setResult(null);
    setProgress(0);
    setImportError(null);
    setXlsxWarning(false);
  }

  const validCount = rows.filter((r) => r._errors.length === 0).length;
  const errorCount = rows.filter((r) => r._errors.length > 0).length;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex items-center gap-2">
        {([1, 2, 3, 4] as const).map((s) => (
          <React.Fragment key={s}>
            <div
              className={cls(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-heading font-600 transition-all",
                step === s
                  ? "bg-[#007AFF] text-white shadow-sm"
                  : step > s
                  ? "bg-[#34C759]/15 text-[#1a7a35]"
                  : "bg-black/[0.05] text-[var(--color-ink-muted)]"
              )}
            >
              {step > s ? <PiCheck size={12} /> : <span>{s}</span>}
              <span className="hidden sm:inline">
                {s === 1 ? "Upload" : s === 2 ? "Map Columns" : s === 3 ? "Validate" : "Done"}
              </span>
            </div>
            {s < 4 && (
              <div className={cls("h-px flex-1", step > s ? "bg-[#34C759]/40" : "bg-black/[0.08]")} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* ── Step 1: Upload ── */}
      {step === 1 && (
        <div className="space-y-4">
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cls(
              "border-2 border-dashed rounded-[16px] p-10 flex flex-col items-center justify-center gap-3 cursor-pointer transition-all",
              isDragging
                ? "border-[#007AFF] bg-[#007AFF]/[0.04]"
                : "border-black/[0.1] hover:border-[#007AFF]/50 hover:bg-[#007AFF]/[0.02]"
            )}
          >
            <div className="w-14 h-14 rounded-full bg-[#007AFF]/10 flex items-center justify-center">
              <PiFileCsv size={28} className="text-[#007AFF]" />
            </div>
            <div className="text-center">
              <p className="font-heading font-600 text-[var(--color-ink)]">
                Drop your CSV file here
              </p>
              <p className="text-sm text-[var(--color-ink-muted)] mt-0.5">
                or click to browse · .csv files only
              </p>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={onInputChange}
            className="hidden"
          />
          {xlsxWarning && (
            <div className="flex items-start gap-3 px-4 py-3 bg-[#FF9500]/10 border border-[#FF9500]/20 rounded-[12px]">
              <PiWarning size={18} className="text-[#FF9500] flex-shrink-0 mt-0.5" />
              <p className="text-sm text-[#A05000]">
                <span className="font-600">Excel file detected.</span> Please save as CSV first:{" "}
                <span className="font-mono text-xs">File → Save As → CSV (Comma delimited)</span>
              </p>
            </div>
          )}
          {importError && (
            <div className="flex items-center gap-2 px-4 py-3 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-[12px]">
              <PiXCircle size={16} className="text-[#FF3B30]" />
              <p className="text-sm text-[#FF3B30]">{importError}</p>
            </div>
          )}
        </div>
      )}

      {/* ── Step 2: Map Columns ── */}
      {step === 2 && (
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-ink-muted)]">
            Map each CSV column to a student field. We've auto-detected matches where possible.
          </p>

          {/* Preview table */}
          <div className="overflow-x-auto rounded-[12px] border border-black/[0.07]">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-black/[0.03] border-b border-black/[0.07]">
                  {headers.map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)] whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rawRows.slice(0, 5).map((row, ri) => (
                  <tr key={ri} className="border-b border-black/[0.04] last:border-0">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 text-xs text-[var(--color-ink-secondary)] whitespace-nowrap max-w-[120px] truncate">
                        {cell || <span className="text-[var(--color-ink-muted)]">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mapping selects */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {headers.map((hdr) => (
              <div key={hdr} className="space-y-1">
                <label className="text-xs font-heading font-600 text-[var(--color-ink-secondary)] uppercase tracking-wide">
                  {hdr}
                </label>
                <select
                  value={mapping[hdr] || ""}
                  onChange={(e) => updateMapping(hdr, e.target.value)}
                  className="w-full h-10 pl-3 pr-8 text-sm font-body rounded-[10px] bg-black/[0.035] border border-black/[0.07] text-[var(--color-ink)] focus:outline-none focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/15 appearance-none cursor-pointer"
                >
                  <option value="">— Skip —</option>
                  {CANONICAL_FIELDS.map((f) => (
                    <option key={f} value={f}>
                      {FIELD_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <Button variant="ghost" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => setStep(1)}>
              Back
            </Button>
            <Button variant="primary" size="sm" icon={<PiArrowRight size={14} />} iconPosition="right" onClick={proceedToValidate}>
              Validate Rows
            </Button>
          </div>
        </div>
      )}

      {/* ── Step 3: Validate ── */}
      {step === 3 && (
        <div className="space-y-4">
          {/* Summary bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#34C759]/15 text-sm font-600 text-[#1a7a35]">
              <PiCheckCircle size={16} />
              {validCount} ready to import
            </div>
            {errorCount > 0 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FF3B30]/10 text-sm font-600 text-[#FF3B30]">
                <PiXCircle size={16} />
                {errorCount} have errors
              </div>
            )}
            <span className="text-xs text-[var(--color-ink-muted)] ml-auto">
              Click any cell to edit inline
            </span>
          </div>

          {/* Validation table */}
          <div className="overflow-x-auto rounded-[12px] border border-black/[0.07]">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="bg-black/[0.03] border-b border-black/[0.07]">
                  <th className="px-3 py-2 w-8" />
                  {["First Name", "Last Name", "Phone", "Email", "Guardian", "Batch", "Fees", "Paid"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)] whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)]">
                    Issues
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr
                    key={ri}
                    className={cls(
                      "border-b border-black/[0.04] last:border-0 transition-colors",
                      row._errors.length > 0 ? "bg-[#FF3B30]/[0.03]" : "hover:bg-black/[0.015]"
                    )}
                  >
                    <td className="px-3 py-1.5 text-center">
                      {row._errors.length === 0 ? (
                        <PiCheckCircle size={16} className="text-[#34C759] mx-auto" />
                      ) : (
                        <PiXCircle size={16} className="text-[#FF3B30] mx-auto" />
                      )}
                    </td>
                    {(
                      [
                        "firstName",
                        "lastName",
                        "phone",
                        "email",
                        "guardianName",
                        "batchName",
                        "totalFees",
                        "paidAmount",
                      ] as Array<keyof ImportStudentRow>
                    ).map((field) => (
                      <td key={field} className="px-1 py-1">
                        <input
                          type="text"
                          value={(row[field] as string | undefined) ?? ""}
                          onChange={(e) => updateCell(ri, field, e.target.value)}
                          className={cls(
                            "w-full px-2 py-1 text-xs rounded-[7px] border transition-all focus:outline-none focus:ring-2",
                            row._errors.some((err) => err.toLowerCase().includes(field.toLowerCase()))
                              ? "border-[#FF3B30]/40 bg-[#FF3B30]/[0.04] focus:ring-[#FF3B30]/20"
                              : "border-transparent bg-transparent hover:border-black/[0.08] hover:bg-black/[0.03] focus:border-[#007AFF]/50 focus:ring-[#007AFF]/15 focus:bg-white"
                          )}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-1.5">
                      {row._errors.length > 0 && (
                        <div className="text-xs text-[#FF3B30] space-y-0.5">
                          {row._errors.map((err, ei) => (
                            <div key={ei}>{err}</div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {importError && (
            <div className="flex items-center gap-2 px-4 py-3 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-[12px]">
              <PiXCircle size={16} className="text-[#FF3B30]" />
              <p className="text-sm text-[#FF3B30]">{importError}</p>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button variant="ghost" size="sm" icon={<PiArrowLeft size={14} />} onClick={() => setStep(2)}>
              Back
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={importing ? <PiSpinner size={14} className="animate-spin" /> : <PiUploadSimple size={14} />}
              loading={importing}
              disabled={validCount === 0 || importing}
              onClick={handleImport}
            >
              Import {validCount} Student{validCount !== 1 ? "s" : ""}
            </Button>
          </div>

          {/* Progress bar shown while importing */}
          {importing && (
            <div className="space-y-1.5">
              <Progress.Root
                className="relative overflow-hidden bg-black/[0.07] rounded-full h-2 w-full"
                value={progress}
              >
                <Progress.Indicator
                  className="bg-[#007AFF] h-full rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </Progress.Root>
              <p className="text-xs text-[var(--color-ink-muted)] text-right">{progress}%</p>
            </div>
          )}
        </div>
      )}

      {/* ── Step 4: Done ── */}
      {step === 4 && result && (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="w-16 h-16 rounded-full bg-[#34C759]/15 flex items-center justify-center">
              <PiCheckCircle size={36} className="text-[#34C759]" />
            </div>
            <div>
              <h3 className="font-heading font-700 text-xl text-[var(--color-ink)]">Import Complete</h3>
              <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                Your students have been added to the system.
              </p>
            </div>
            <div className="flex gap-4">
              <div className="text-center px-6 py-3 bg-[#34C759]/10 rounded-[12px]">
                <p className="font-heading font-700 text-2xl text-[#1a7a35]">{result.imported}</p>
                <p className="text-xs text-[#1a7a35]/70 font-600">Imported</p>
              </div>
              <div className="text-center px-6 py-3 bg-black/[0.04] rounded-[12px]">
                <p className="font-heading font-700 text-2xl text-[var(--color-ink)]">{result.skipped}</p>
                <p className="text-xs text-[var(--color-ink-muted)] font-600">Skipped</p>
              </div>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="rounded-[12px] border border-[#FF3B30]/20 bg-[#FF3B30]/[0.03] p-4 space-y-1">
              <p className="text-sm font-heading font-600 text-[#FF3B30] mb-2">
                {result.errors.length} row{result.errors.length !== 1 ? "s" : ""} had errors:
              </p>
              {result.errors.slice(0, 20).map((e, i) => (
                <p key={i} className="text-xs text-[#FF3B30]/80">
                  Row {e.row}: {e.message}
                </p>
              ))}
              {result.errors.length > 20 && (
                <p className="text-xs text-[var(--color-ink-muted)]">
                  …and {result.errors.length - 20} more
                </p>
              )}
            </div>
          )}

          <Button variant="secondary" size="sm" onClick={resetWizard}>
            Import Another File
          </Button>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  Template Download Tab
// ═══════════════════════════════════════════════════════════════════════════════
function TemplateDownloadTab() {
  function downloadTemplate() {
    const header =
      "Admission No,First Name,Last Name,Phone,Guardian Name,Guardian Phone,Email,Batch Name,Course Name,Total Fees,Paid Amount,Address";
    const rows = [
      "ADM-0001,Rahul,Sharma,9876543210,Suresh Sharma,9876543211,rahul@example.com,Batch A,JEE Mains 2025,45000,20000,123 Main Street Jaipur",
      "ADM-0002,Priya,Verma,9876543212,Ramesh Verma,9876543213,priya@example.com,Batch B,NEET UG 2025,50000,50000,456 Gandhi Nagar Delhi",
      "ADM-0003,Amit,Patel,9876543214,Suresh Patel,9876543215,,Batch A,Class 12 Boards,30000,15000,789 Station Road Ahmedabad",
    ];
    const csvString = [header, ...rows].join("\n");
    const blob = new Blob([csvString], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "student-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const fields = [
    { col: "Admission No", desc: "Leave blank to auto-generate (e.g. ADM-0042)", required: false },
    { col: "First Name", desc: "Student's first name", required: true },
    { col: "Last Name", desc: "Student's last name", required: true },
    { col: "Phone", desc: "10-digit Indian mobile number", required: true },
    { col: "Guardian Name", desc: "Parent or guardian's full name", required: false },
    { col: "Guardian Phone", desc: "Parent or guardian's phone", required: false },
    { col: "Email", desc: "Student's email address", required: false },
    { col: "Batch Name", desc: "Batch name exactly as in your system", required: false },
    { col: "Course Name", desc: "Course or stream (e.g. JEE Mains 2025)", required: false },
    { col: "Total Fees", desc: "Total fee amount in ₹ (numbers only)", required: false },
    { col: "Paid Amount", desc: "Amount already paid in ₹", required: false },
    { col: "Address", desc: "Student's home address", required: false },
  ];

  return (
    <div className="space-y-5">
      {/* Download card */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-5 bg-gradient-to-r from-[#007AFF]/[0.06] to-[#5856D6]/[0.04] rounded-[16px] border border-[#007AFF]/15">
        <div className="flex-1">
          <h4 className="font-heading font-700 text-[var(--color-ink)]">Student Import Template</h4>
          <p className="text-sm text-[var(--color-ink-muted)] mt-0.5">
            Download this CSV template, fill in your students' data, then upload it in the CSV Import tab.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<PiDownloadSimple size={15} />}
          onClick={downloadTemplate}
        >
          Download Template
        </Button>
      </div>

      {/* Column reference */}
      <div>
        <h4 className="font-heading font-600 text-sm text-[var(--color-ink)] mb-3">Column Reference</h4>
        <div className="rounded-[12px] border border-black/[0.07] overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-black/[0.03] border-b border-black/[0.07]">
                <th className="px-4 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)]">Column</th>
                <th className="px-4 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)]">Description</th>
                <th className="px-4 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)]">Required</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => (
                <tr key={f.col} className="border-b border-black/[0.04] last:border-0">
                  <td className="px-4 py-2.5 font-mono text-xs text-[var(--color-ink)]">{f.col}</td>
                  <td className="px-4 py-2.5 text-xs text-[var(--color-ink-secondary)]">{f.desc}</td>
                  <td className="px-4 py-2.5">
                    {f.required ? (
                      <span className="inline-flex items-center gap-1 text-xs font-600 text-[#FF3B30]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B30] inline-block" />
                        Required
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--color-ink-muted)]">Optional</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Instructions */}
      <div className="space-y-2">
        <h4 className="font-heading font-600 text-sm text-[var(--color-ink)]">How to fill the template</h4>
        <ol className="space-y-1.5 text-sm text-[var(--color-ink-secondary)]">
          {[
            "Open the downloaded file in Microsoft Excel or Google Sheets.",
            "Fill each row with one student's data. Do not change the header row.",
            "For Total Fees and Paid Amount, enter numbers only (no ₹ symbol or commas).",
            "Save the file as CSV: File → Save As → CSV (Comma delimited).",
            "Upload the saved CSV file in the CSV Import tab.",
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#007AFF]/10 text-[#007AFF] flex items-center justify-center text-[11px] font-heading font-700 mt-0.5">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  WhatsApp Import Tab
// ═══════════════════════════════════════════════════════════════════════════════
interface WhatsAppParticipant {
  phone: string;
  name: string;
  selected: boolean;
}

function WhatsAppImportTab() {
  const [participants, setParticipants] = useState<WhatsAppParticipant[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function parseWhatsApp(text: string): WhatsAppParticipant[] {
    // Strip spaces/dashes before matching phone numbers
    const cleaned = text.replace(/[\s\-]/g, "");
    const phoneRegex = /(?:\+91|91|0)?([6-9]\d{9})/g;

    // Extract phone+name pairs from message lines
    // Format: DD/MM/YYYY, HH:MM - Name: message  (or with AM/PM)
    const lineRegex =
      /^\d{1,2}\/\d{1,2}\/\d{2,4},\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*-\s*([^:]+):/gim;

    const nameByPhone = new Map<string, string>();

    // Try to match lines to extract names, then associate with nearby phones
    const originalLines = text.split(/\r?\n/);
    for (const line of originalLines) {
      const lineMatch = lineRegex.exec(line);
      lineRegex.lastIndex = 0; // reset for next iteration

      if (lineMatch) {
        const name = lineMatch[1].trim();
        // Find phone in this line
        const lineClean = line.replace(/[\s\-]/g, "");
        const phoneMatch = lineClean.match(/(?:\+91|91|0)?([6-9]\d{9})/);
        if (phoneMatch) {
          const phone = phoneMatch[1];
          if (!nameByPhone.has(phone)) {
            nameByPhone.set(phone, name);
          }
        }
      }
    }

    // Extract all phones from the entire (cleaned) text
    const allPhones = new Set<string>();
    let m: RegExpExecArray | null;
    const phoneRegex2 = /(?:\+91|91|0)?([6-9]\d{9})/g;
    while ((m = phoneRegex2.exec(cleaned)) !== null) {
      allPhones.add(m[1]);
    }

    // Build participant list
    const result: WhatsAppParticipant[] = [];
    allPhones.forEach((phone) => {
      result.push({
        phone,
        name: nameByPhone.get(phone) || phone,
        selected: true,
      });
    });

    // Sort by name
    result.sort((a, b) => a.name.localeCompare(b.name));
    return result;
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = (ev.target?.result as string) || "";
      const parsed = parseWhatsApp(text);
      if (parsed.length === 0) {
        setError("No Indian phone numbers found. Make sure this is a WhatsApp group export (.txt).");
      }
      setParticipants(parsed);
      setLoading(false);
    };
    reader.onerror = () => {
      setError("Could not read the file.");
      setLoading(false);
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  }

  function toggleSelect(phone: string) {
    setParticipants((prev) =>
      prev.map((p) => (p.phone === phone ? { ...p, selected: !p.selected } : p))
    );
  }

  function selectAll() {
    setParticipants((prev) => prev.map((p) => ({ ...p, selected: true })));
  }
  function deselectAll() {
    setParticipants((prev) => prev.map((p) => ({ ...p, selected: false })));
  }

  async function handleImport() {
    const selected = participants.filter((p) => p.selected);
    if (selected.length === 0) {
      setError("Please select at least one participant.");
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const students = selected.map((p) => {
        const parts = p.name.trim().split(" ");
        return {
          firstName: parts[0] || p.name,
          lastName: parts.length > 1 ? parts.slice(1).join(" ") : parts[0],
          phone: p.phone,
        };
      });
      const res = await fetch("/api/import/students", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || "Import failed.");
        return;
      }
      setResult(json.data as ImportResult);
      setParticipants([]);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setImporting(false);
    }
  }

  const selectedCount = participants.filter((p) => p.selected).length;

  return (
    <div className="space-y-5">
      {!result && (
        <>
          {/* Upload area */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-5 bg-gradient-to-r from-[#34C759]/[0.06] to-[#30D158]/[0.04] rounded-[16px] border border-[#34C759]/15">
            <div className="flex items-center gap-3 flex-1">
              <div className="w-10 h-10 rounded-full bg-[#34C759]/15 flex items-center justify-center flex-shrink-0">
                <PiWhatsappLogo size={20} className="text-[#34C759]" />
              </div>
              <div>
                <h4 className="font-heading font-700 text-[var(--color-ink)]">Upload WhatsApp Group Export</h4>
                <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                  WhatsApp group → ⋮ → More → Export Chat → Without Media (.txt)
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={<PiUploadSimple size={14} />}
              loading={loading}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose .txt File
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,text/plain"
              onChange={onFileChange}
              className="hidden"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 px-4 py-3 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-[12px]">
              <PiXCircle size={16} className="text-[#FF3B30] flex-shrink-0 mt-0.5" />
              <p className="text-sm text-[#FF3B30]">{error}</p>
            </div>
          )}

          {/* Instructions (shown before upload) */}
          {participants.length === 0 && !loading && (
            <div className="space-y-2">
              <h4 className="font-heading font-600 text-sm text-[var(--color-ink)]">How to export a WhatsApp group</h4>
              <ol className="space-y-1.5 text-sm text-[var(--color-ink-secondary)]">
                {[
                  "Open your WhatsApp group (student batch group or inquiry group).",
                  "Tap the group name → three dots (⋮) → More → Export Chat.",
                  "Select 'Without Media' and save the .txt file.",
                  "Upload that file above.",
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#34C759]/15 text-[#34C759] flex items-center justify-center text-[11px] font-heading font-700 mt-0.5">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Participants table */}
          {participants.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-heading font-600 text-[var(--color-ink)]">
                  {participants.length} participants found · {selectedCount} selected
                </span>
                <div className="ml-auto flex gap-2">
                  <Button variant="ghost" size="sm" onClick={selectAll}>Select All</Button>
                  <Button variant="ghost" size="sm" onClick={deselectAll}>Deselect All</Button>
                </div>
              </div>

              <div className="overflow-y-auto max-h-72 rounded-[12px] border border-black/[0.07]">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white/95 backdrop-blur-sm">
                    <tr className="border-b border-black/[0.07]">
                      <th className="px-3 py-2.5 w-10 text-center font-heading font-600 text-xs text-[var(--color-ink-secondary)]">✓</th>
                      <th className="px-3 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)]">Name</th>
                      <th className="px-3 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)]">Phone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {participants.map((p) => (
                      <tr
                        key={p.phone}
                        onClick={() => toggleSelect(p.phone)}
                        className={cls(
                          "border-b border-black/[0.04] last:border-0 cursor-pointer transition-colors",
                          p.selected ? "bg-[#007AFF]/[0.03] hover:bg-[#007AFF]/[0.05]" : "hover:bg-black/[0.02]"
                        )}
                      >
                        <td className="px-3 py-2 text-center">
                          <div className={cls(
                            "w-4 h-4 rounded border mx-auto flex items-center justify-center transition-all",
                            p.selected
                              ? "bg-[#007AFF] border-[#007AFF]"
                              : "border-black/20 bg-transparent"
                          )}>
                            {p.selected && <PiCheck size={10} className="text-white" />}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-[var(--color-ink)]">{p.name}</td>
                        <td className="px-3 py-2 font-mono text-xs text-[var(--color-ink-secondary)]">{p.phone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Button
                variant="primary"
                size="sm"
                icon={importing ? <PiSpinner size={14} className="animate-spin" /> : <PiUploadSimple size={14} />}
                loading={importing}
                disabled={selectedCount === 0 || importing}
                onClick={handleImport}
              >
                Import {selectedCount} Student{selectedCount !== 1 ? "s" : ""}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Result */}
      {result && (
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <div className="w-16 h-16 rounded-full bg-[#34C759]/15 flex items-center justify-center">
            <PiCheckCircle size={36} className="text-[#34C759]" />
          </div>
          <h3 className="font-heading font-700 text-xl text-[var(--color-ink)]">Import Complete</h3>
          <div className="flex gap-4">
            <div className="text-center px-6 py-3 bg-[#34C759]/10 rounded-[12px]">
              <p className="font-heading font-700 text-2xl text-[#1a7a35]">{result.imported}</p>
              <p className="text-xs text-[#1a7a35]/70 font-600">Imported</p>
            </div>
            <div className="text-center px-6 py-3 bg-black/[0.04] rounded-[12px]">
              <p className="font-heading font-700 text-2xl text-[var(--color-ink)]">{result.skipped}</p>
              <p className="text-xs text-[var(--color-ink-muted)] font-600">Skipped</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setResult(null)}>
            Import More
          </Button>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  AI Photo Import Tab
// ═══════════════════════════════════════════════════════════════════════════════
type AiStudentRow = { _id: string } & ImportStudentRow;
type AiPhaseState = "upload" | "loading" | "review" | "done";

const LOADING_MESSAGES = [
  "Analyzing image...",
  "Detecting student rows...",
  "Extracting names and numbers...",
  "Organizing data...",
];

const AI_REVIEW_COLUMNS: Array<{
  key: keyof ImportStudentRow;
  label: string;
  minW: string;
}> = [
  { key: "guardianName", label: "Guardian", minW: "100px" },
  { key: "guardianPhone", label: "Guardian Phone", minW: "110px" },
  { key: "admissionNumber", label: "Admission No", minW: "90px" },
  { key: "batchName", label: "Batch", minW: "80px" },
  { key: "totalFees", label: "Total Fees", minW: "80px" },
  { key: "paidAmount", label: "Paid", minW: "70px" },
  { key: "dueAmount", label: "Due", minW: "70px" },
  { key: "address", label: "Address", minW: "120px" },
];

function genId(): string {
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

function phoneStatus(phone: string | undefined | null): "valid" | "missing" | "invalid" {
  if (!phone || phone.trim() === "") return "missing";
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return "valid";
  return "invalid";
}

function rowStatus(row: ImportStudentRow): "ok" | "phone_only_warn" | "missing_both" {
  const hasPhone = !!(row.phone?.trim());
  const hasEmail = !!(row.email?.trim());
  if (hasPhone) return "ok";
  if (!hasPhone && hasEmail) return "phone_only_warn";
  return "missing_both";
}

function AiPhotoImportTab() {
  const [phase, setPhase] = useState<AiPhaseState>("upload");
  const [isDragging, setIsDragging] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [rows, setRows] = useState<AiStudentRow[]>([]);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [includeIncomplete, setIncludeIncomplete] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cycle loading messages
  React.useEffect(() => {
    if (phase === "loading") {
      setLoadingMsgIdx(0);
      loadingIntervalRef.current = setInterval(() => {
        setLoadingMsgIdx((i) => (i + 1) % LOADING_MESSAGES.length);
      }, 1500);
    } else {
      if (loadingIntervalRef.current) {
        clearInterval(loadingIntervalRef.current);
        loadingIntervalRef.current = null;
      }
    }
    return () => {
      if (loadingIntervalRef.current) clearInterval(loadingIntervalRef.current);
    };
  }, [phase]);

  function handleFileSelect(file: File) {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setRows([]);
    setError(null);
  }

  function onFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
    e.target.value = "";
  }

  function onDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }
  function onDragLeave() {
    setIsDragging(false);
  }
  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  }

  async function handleExtract() {
    if (!imageFile) return;
    setPhase("loading");
    setError(null);
    try {
      const fd = new FormData();
      fd.append("image", imageFile);
      const res = await fetch("/api/import/ai-photo", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || "AI extraction failed. Please try again.");
        setPhase("upload");
        return;
      }
      const extracted: ImportStudentRow[] = Array.isArray(json.data?.students)
        ? json.data.students
        : [];
      if (extracted.length === 0) {
        setError("No student data found in the image. Try a clearer photo of the register.");
        setPhase("upload");
        return;
      }
      setRows(extracted.map((s, i) => ({ ...s, _id: genId() + i })));
      setPhase("review");
    } catch {
      setError("Network error. Please try again.");
      setPhase("upload");
    }
  }

  function updateCell(id: string, field: keyof ImportStudentRow, value: string) {
    setRows((prev) => prev.map((r) => (r._id === id ? { ...r, [field]: value } : r)));
  }

  function deleteRow(id: string) {
    setRows((prev) => prev.filter((r) => r._id !== id));
  }

  function addRow() {
    setRows((prev) => [...prev, { _id: genId(), firstName: "", lastName: "", phone: "" }]);
  }

  async function handleImport() {
    const toImport = includeIncomplete
      ? rows
      : rows.filter((r) => r.phone?.trim() || r.email?.trim());
    if (toImport.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const payload = toImport.map(({ _id: _unused, ...rest }) => rest);
      const res = await fetch("/api/import/students", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || "Import failed.");
        return;
      }
      setImportResult(json.data as ImportResult);
      setPhase("done");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setImporting(false);
    }
  }

  function resetAll() {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl(null);
    setRows([]);
    setError(null);
    setImportResult(null);
    setIncludeIncomplete(false);
    setEditingNameId(null);
    setPhase("upload");
  }

  // Determine which optional columns to show (at least one row has a value)
  const visibleOptionalCols = AI_REVIEW_COLUMNS.filter((col) =>
    rows.some((r) => {
      const v = r[col.key];
      return v !== null && v !== undefined && String(v).trim() !== "";
    })
  );

  const validCount = rows.filter((r) => rowStatus(r) === "ok").length;
  const missingBothCount = rows.filter((r) => rowStatus(r) === "missing_both").length;
  const warningCount = missingBothCount;
  const importCount = includeIncomplete ? rows.length : rows.filter((r) => r.phone?.trim() || r.email?.trim()).length;

  // ── Upload Phase ──────────────────────────────────────────────────────────
  if (phase === "upload" || phase === "loading") {
    return (
      <div className="space-y-5">
        {/* Drop zone */}
        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => phase === "upload" && fileInputRef.current?.click()}
          className={cls(
            "w-full border-2 border-dashed rounded-[16px] flex flex-col items-center justify-center gap-3 transition-all overflow-hidden cursor-pointer",
            phase === "loading" ? "cursor-default" : "",
            isDragging
              ? "border-[#AF52DE] bg-[#AF52DE]/[0.04]"
              : "border-black/[0.1] hover:border-[#AF52DE]/50 hover:bg-[#AF52DE]/[0.02]"
          )}
          style={{ minHeight: "220px" }}
        >
          {phase === "loading" ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <PiSpinner size={36} className="text-[#AF52DE] animate-spin" />
              <p className="font-heading font-600 text-[var(--color-ink)]">
                {LOADING_MESSAGES[loadingMsgIdx]}
              </p>
              <p className="text-xs text-[var(--color-ink-muted)]">Please wait…</p>
            </div>
          ) : imagePreviewUrl ? (
            <div className="w-full h-full flex flex-col items-center gap-3 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagePreviewUrl}
                alt="Register preview"
                className="max-h-48 object-contain rounded-[10px] shadow-sm"
              />
              {imageFile && (
                <p className="text-xs text-[var(--color-ink-muted)]">
                  <span className="font-600 text-[var(--color-ink)]">{imageFile.name}</span>{" "}
                  · {(imageFile.size / 1024).toFixed(0)} KB · Click to change
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-8 px-4 text-center">
              <div className="w-16 h-16 rounded-full bg-[#AF52DE]/10 flex items-center justify-center">
                <PiCamera size={30} className="text-[#AF52DE]" />
              </div>
              <div>
                <p className="font-heading font-600 text-[var(--color-ink)]">
                  Drop your register photo here
                </p>
                <p className="text-sm text-[var(--color-ink-muted)] mt-0.5">
                  or click to browse · JPG, PNG, WEBP, HEIC
                </p>
              </div>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          onChange={onFileInputChange}
          className="hidden"
        />

        {/* Extract button */}
        <Button
          variant="primary"
          size="md"
          icon={
            phase === "loading" ? (
              <PiSpinner size={16} className="animate-spin" />
            ) : (
              <PiCamera size={16} />
            )
          }
          loading={phase === "loading"}
          disabled={!imageFile || phase === "loading"}
          onClick={handleExtract}
          className="w-full sm:w-auto"
        >
          {phase === "loading" ? LOADING_MESSAGES[loadingMsgIdx] : "Extract Data with AI"}
        </Button>

        {error && (
          <div className="flex items-start gap-2 px-4 py-3 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-[12px]">
            <PiXCircle size={16} className="text-[#FF3B30] flex-shrink-0 mt-0.5" />
            <p className="text-sm text-[#FF3B30]">{error}</p>
          </div>
        )}

        {/* Tips */}
        <div className="space-y-1.5">
          <p className="text-xs font-600 text-[var(--color-ink-secondary)]">Tips for best results:</p>
          <ul className="space-y-1 text-xs text-[var(--color-ink-muted)]">
            {[
              "Good lighting — no shadows on the page",
              "Camera directly above the register",
              "Text should be clearly readable",
              "One page at a time for best accuracy",
            ].map((tip) => (
              <li key={tip} className="flex items-center gap-1.5">
                <span className="text-[#AF52DE]">•</span>
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  // ── Done Phase ────────────────────────────────────────────────────────────
  if (phase === "done" && importResult) {
    return (
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <div className="w-16 h-16 rounded-full bg-[#34C759]/15 flex items-center justify-center">
          <PiCheckCircle size={36} className="text-[#34C759]" />
        </div>
        <div>
          <h3 className="font-heading font-700 text-xl text-[var(--color-ink)]">
            {importResult.imported} student{importResult.imported !== 1 ? "s" : ""} imported successfully
          </h3>
          <p className="text-sm text-[var(--color-ink-muted)] mt-1">
            Your register data has been added to the system.
          </p>
        </div>
        <div className="flex gap-4">
          <div className="text-center px-6 py-3 bg-[#34C759]/10 rounded-[12px]">
            <p className="font-heading font-700 text-2xl text-[#1a7a35]">{importResult.imported}</p>
            <p className="text-xs text-[#1a7a35]/70 font-600">Imported</p>
          </div>
          {importResult.skipped > 0 && (
            <div className="text-center px-6 py-3 bg-black/[0.04] rounded-[12px]">
              <p className="font-heading font-700 text-2xl text-[var(--color-ink)]">{importResult.skipped}</p>
              <p className="text-xs text-[var(--color-ink-muted)] font-600">Skipped</p>
            </div>
          )}
        </div>
        <div className="flex gap-3">
          <a href="/students">
            <Button variant="primary" size="sm" icon={<PiArrowRight size={14} />} iconPosition="right">
              View Students
            </Button>
          </a>
          <Button variant="secondary" size="sm" onClick={resetAll}>
            Scan Another Page
          </Button>
        </div>
      </div>
    );
  }

  // ── Review Phase (full-screen overlay modal) ───────────────────────────────
  return (
    <>
      {/* Placeholder content so the page doesn't collapse */}
      <div className="py-4 text-center text-sm text-[var(--color-ink-muted)]">
        Reviewing extracted data…
      </div>

      {/* Full-screen overlay */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.5)" }}>
        <div
          className="bg-white rounded-2xl shadow-2xl w-full flex flex-col"
          style={{ maxWidth: "900px", maxHeight: "90vh" }}
        >
          {/* Modal header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.07] flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#34C759]/15 flex items-center justify-center">
                <PiCheckCircle size={20} className="text-[#34C759]" />
              </div>
              <div>
                <p className="font-heading font-700 text-[var(--color-ink)] text-[#1a7a35]">
                  ✓ {rows.length} student{rows.length !== 1 ? "s" : ""} extracted
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">Review and edit before importing</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={resetAll}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={importing ? <PiSpinner size={14} className="animate-spin" /> : <PiUploadSimple size={14} />}
                loading={importing}
                disabled={importing || importCount === 0}
                onClick={handleImport}
              >
                Import {importCount} Student{importCount !== 1 ? "s" : ""}
              </Button>
            </div>
          </div>

          {/* Error banner */}
          {error && (
            <div className="mx-6 mt-3 flex items-start gap-2 px-4 py-3 bg-[#FF3B30]/10 border border-[#FF3B30]/20 rounded-[12px] flex-shrink-0">
              <PiXCircle size={16} className="text-[#FF3B30] flex-shrink-0 mt-0.5" />
              <p className="text-sm text-[#FF3B30]">{error}</p>
            </div>
          )}

          {/* Table — scrollable */}
          <div className="overflow-auto flex-1 px-2">
            <table className="w-full text-sm" style={{ minWidth: "650px" }}>
              <thead className="sticky top-0 bg-white z-10">
                <tr className="border-b border-black/[0.07]">
                  <th className="px-3 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)] whitespace-nowrap" style={{ minWidth: "160px" }}>
                    Name
                  </th>
                  <th className="px-3 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)] whitespace-nowrap" style={{ minWidth: "110px" }}>
                    Phone
                  </th>
                  {visibleOptionalCols.map((col) => (
                    <th
                      key={col.key}
                      className="px-3 py-2.5 text-left font-heading font-600 text-xs text-[var(--color-ink-secondary)] whitespace-nowrap"
                      style={{ minWidth: col.minW }}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="px-2 py-2.5 w-9" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const ps = phoneStatus(row.phone);
                  const rs = rowStatus(row);
                  const rowCls =
                    rs === "missing_both"
                      ? "bg-red-50 border-l-2 border-red-400"
                      : rs === "phone_only_warn"
                      ? "bg-yellow-50 border-l-2 border-yellow-400"
                      : "hover:bg-gray-50";
                  return (
                    <tr key={row._id} className={cls("border-b border-black/[0.04] last:border-0 transition-colors", rowCls)}>
                      {/* Name cell */}
                      <td className="px-2 py-1">
                        {editingNameId === row._id ? (
                          <div className="flex gap-1">
                            <input
                              autoFocus
                              type="text"
                              placeholder="First"
                              value={row.firstName ?? ""}
                              onChange={(e) => updateCell(row._id, "firstName", e.target.value)}
                              onBlur={() => setEditingNameId(null)}
                              className="w-1/2 px-2 py-1 text-xs rounded-[7px] border border-[#007AFF]/50 bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/15"
                            />
                            <input
                              type="text"
                              placeholder="Last"
                              value={row.lastName ?? ""}
                              onChange={(e) => updateCell(row._id, "lastName", e.target.value)}
                              onBlur={() => setEditingNameId(null)}
                              className="w-1/2 px-2 py-1 text-xs rounded-[7px] border border-[#007AFF]/50 bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/15"
                            />
                          </div>
                        ) : (
                          <div
                            onClick={() => setEditingNameId(row._id)}
                            className="px-2 py-1 text-xs text-[var(--color-ink)] rounded-[7px] cursor-text hover:bg-black/[0.04] transition-colors"
                          >
                            {[row.firstName, row.lastName].filter(Boolean).join(" ") || (
                              <span className="text-[var(--color-ink-muted)]">— click to edit —</span>
                            )}
                          </div>
                        )}
                      </td>
                      {/* Phone cell */}
                      <td className="px-2 py-1">
                        <input
                          type="text"
                          value={row.phone ?? ""}
                          onChange={(e) => updateCell(row._id, "phone", e.target.value)}
                          className={cls(
                            "w-full px-2 py-1 text-xs rounded-[7px] border transition-all focus:outline-none focus:ring-2 font-mono",
                            ps === "invalid"
                              ? "border-red-300 bg-red-50 focus:ring-red-200"
                              : "border-transparent bg-transparent hover:border-black/[0.08] hover:bg-black/[0.03] focus:border-[#007AFF]/50 focus:ring-[#007AFF]/15 focus:bg-white"
                          )}
                        />
                      </td>
                      {/* Optional columns */}
                      {visibleOptionalCols.map((col) => (
                        <td key={col.key} className="px-2 py-1">
                          <input
                            type="text"
                            value={(row[col.key] as string | undefined) ?? ""}
                            onChange={(e) => updateCell(row._id, col.key, e.target.value)}
                            className="w-full px-2 py-1 text-xs rounded-[7px] border border-transparent bg-transparent hover:border-black/[0.08] hover:bg-black/[0.03] focus:border-[#007AFF]/50 focus:ring-2 focus:ring-[#007AFF]/15 focus:bg-white focus:outline-none transition-all"
                          />
                        </td>
                      ))}
                      {/* Delete */}
                      <td className="px-2 py-1 text-center">
                        <button
                          onClick={() => deleteRow(row._id)}
                          className="p-1 rounded-[6px] text-[var(--color-ink-muted)] hover:text-[#FF3B30] hover:bg-[#FF3B30]/[0.08] transition-colors"
                          title="Delete row"
                        >
                          <PiTrash size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Add row */}
          <div className="px-6 py-2 border-t border-black/[0.04] flex-shrink-0">
            <button
              onClick={addRow}
              className="text-xs text-[#007AFF] font-600 hover:underline"
            >
              + Add Row
            </button>
          </div>

          {/* Modal footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-black/[0.07] flex-shrink-0 bg-black/[0.015] rounded-b-2xl">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="flex items-center gap-1.5 text-sm font-600 text-[#1a7a35]">
                <PiCheckCircle size={15} />
                {validCount} ready to import
              </span>
              {warningCount > 0 && (
                <span className="flex items-center gap-1.5 text-sm font-600 text-[#B45309]">
                  <PiWarning size={15} />
                  {warningCount} row{warningCount !== 1 ? "s" : ""} missing both email &amp; phone
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {warningCount > 0 && (
                <label className="flex items-center gap-2 text-xs text-[var(--color-ink-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeIncomplete}
                    onChange={(e) => setIncludeIncomplete(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#007AFF]"
                  />
                  Include rows with neither email nor phone
                </label>
              )}
              <Button
                variant="primary"
                size="sm"
                icon={importing ? <PiSpinner size={14} className="animate-spin" /> : <PiUploadSimple size={14} />}
                loading={importing}
                disabled={importing || importCount === 0}
                onClick={handleImport}
              >
                Import {importCount} Student{importCount !== 1 ? "s" : ""}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  Main Page
// ═══════════════════════════════════════════════════════════════════════════════
const TAB_CONFIG = [
  {
    value: "csv",
    label: "CSV Import",
    icon: <PiFileCsv size={16} />,
    color: "#007AFF",
  },
  {
    value: "template",
    label: "Download Template",
    icon: <PiDownloadSimple size={16} />,
    color: "#34C759",
  },
  {
    value: "whatsapp",
    label: "WhatsApp Import",
    icon: <PiWhatsappLogo size={16} />,
    color: "#25D366",
  },
  {
    value: "ai-photo",
    label: "AI Photo Import",
    icon: <PiCamera size={16} />,
    color: "#AF52DE",
  },
] as const;

export default function ImportPage() {
  const [activeTab, setActiveTab] = useState<string>("csv");

  return (
    <div className="max-w-[1100px] mx-auto">
      {/* Page header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-9 h-9 rounded-[11px] bg-[#007AFF]/10 flex items-center justify-center">
            <PiUploadSimple size={18} className="text-[#007AFF]" />
          </div>
          <h1 className="font-heading font-700 text-2xl sm:text-[28px] text-[var(--color-ink)]">
            Import Students
          </h1>
        </div>
        <p className="text-sm text-[var(--color-ink-secondary)] ml-12">
          Migrate your existing student data — from CSV files, WhatsApp groups, or a register photo.
        </p>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "CSV / Excel", desc: "Bulk import with column mapping", icon: <PiFileCsv size={18} />, color: "#007AFF" },
          { label: "Template", desc: "Download & fill our ready template", icon: <PiDownloadSimple size={18} />, color: "#34C759" },
          { label: "WhatsApp", desc: "Import from group chat export", icon: <PiWhatsappLogo size={18} />, color: "#25D366" },
          { label: "AI Photo", desc: "Scan handwritten register with AI", icon: <PiCamera size={18} />, color: "#AF52DE" },
        ].map((m) => (
          <div
            key={m.label}
            className="p-3.5 rounded-[14px] border border-black/[0.06] bg-white/70 backdrop-blur-sm flex items-start gap-2.5"
          >
            <div
              className="w-8 h-8 rounded-[9px] flex items-center justify-center flex-shrink-0 mt-0.5"
              style={{ backgroundColor: `${m.color}18` }}
            >
              <span style={{ color: m.color }}>{m.icon}</span>
            </div>
            <div className="min-w-0">
              <p className="font-heading font-600 text-xs text-[var(--color-ink)]">{m.label}</p>
              <p className="text-[11px] text-[var(--color-ink-muted)] leading-tight mt-0.5">{m.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        {/* Tab list */}
        <Tabs.List className="flex gap-1 p-1 bg-black/[0.04] rounded-[14px] mb-5">
          {TAB_CONFIG.map((tab) => (
            <Tabs.Trigger
              key={tab.value}
              value={tab.value}
              className={cls(
                "flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-[11px] text-xs font-heading font-600 transition-all duration-150",
                "data-[state=active]:bg-white data-[state=active]:shadow-sm",
                "data-[state=inactive]:text-[var(--color-ink-muted)] data-[state=inactive]:hover:text-[var(--color-ink)] data-[state=inactive]:hover:bg-white/50"
              )}
              style={
                activeTab === tab.value
                  ? { color: tab.color }
                  : {}
              }
            >
              <span>{tab.icon}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* Tab panels */}
        <Tabs.Content value="csv" className="outline-none">
          <Card padding="lg">
            <CardHeader
              title="CSV Import"
              subtitle="Upload a CSV file and map columns to student fields"
              icon={<PiFileCsv size={18} />}
            />
            <CsvImportTab />
          </Card>
        </Tabs.Content>

        <Tabs.Content value="template" className="outline-none">
          <Card padding="lg">
            <CardHeader
              title="Download Template"
              subtitle="Get our pre-formatted CSV template ready to fill"
              icon={<PiDownloadSimple size={18} />}
            />
            <TemplateDownloadTab />
          </Card>
        </Tabs.Content>

        <Tabs.Content value="whatsapp" className="outline-none">
          <Card padding="lg">
            <CardHeader
              title="WhatsApp Group Import"
              subtitle="Extract phone numbers from a WhatsApp group chat export"
              icon={<PiWhatsappLogo size={18} />}
            />
            <WhatsAppImportTab />
          </Card>
        </Tabs.Content>

        <Tabs.Content value="ai-photo" className="outline-none">
          <Card padding="lg">
            <CardHeader
              title="AI Photo Import"
              subtitle="Photograph your handwritten register — Gemini AI extracts the data"
              icon={<PiCamera size={18} />}
            />
            <AiPhotoImportTab />
          </Card>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
