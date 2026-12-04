import { NextRequest } from "next/server";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import { StudentModel, LeadModel, StudentFeeModel } from "@/lib/server/models";
import { withInstituteScope } from "@/lib/server/tenant";
import { ensureMongoConnected } from "@/lib/server/db";
import { getPlanConfig, hasPlanFeature } from "@/lib/plans";

const READ_ROLES = ["institute_owner", "admin", "accountant", "super_admin"];

/**
 * Sanitize a single CSV cell value.
 *
 * Defences applied:
 *   1. Null/undefined → empty string
 *   2. Formula injection: prefix cells starting with =, +, -, @, TAB, CR
 *      with a single quote so spreadsheet apps treat them as text.
 *   3. Quote and comma wrapping for values that contain commas, quotes or
 *      newlines (RFC 4180).
 */
function sanitizeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);

  // Strip leading/trailing whitespace before injection check
  const trimmed = str.trimStart();

  // CSV formula injection characters: = + - @ TAB(0x09) CR(0x0D)
  // Prefix with apostrophe to neutralise the formula in Excel / Google Sheets
  const INJECTION_CHARS = /^[=+\-@\t\r]/;
  const safe = INJECTION_CHARS.test(trimmed) ? `'${str}` : str;

  // RFC 4180: wrap in double-quotes if the value contains a comma, double-quote, or newline
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n") || safe.includes("\r")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function arrayToCsv(data: Record<string, unknown>[]): string {
  if (data.length === 0) return "";
  const headers = Object.keys(data[0]);
  const headerRow = headers.map(sanitizeCsvCell).join(",");
  const rows = data.map((row) =>
    headers.map((h) => sanitizeCsvCell(row[h])).join(",")
  );
  return [headerRow, ...rows].join("\n");
}

export async function GET(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to export data.");
    }

    // ⚡ Plan-based export gate — strictly Pro Enterprise (₹100/mo) only
    const canExport = hasPlanFeature(
      ctx.institute.subscriptionPlan,
      ctx.institute.subscriptionStatus,
      ctx.institute.subscriptionExpiresAt,
      "excelExport"
    );
    if (!canExport) {
      throw ApiError.Forbidden(
        "CSV / Excel export is available on the Pro Enterprise plan (₹100/mo). Upgrade your subscription to unlock full data export.",
        { code: "E_PLAN_LIMIT_REACHED" }
      );
    }

    await ensureMongoConnected();

    const url = new URL(req.url);
    const type = url.searchParams.get("type") ?? "students";

    let csvData: Record<string, unknown>[] = [];
    let filename = "";

    switch (type) {
      case "students": {
        const students = await StudentModel.find(withInstituteScope(ctx, {}))
          .sort({ createdAt: -1 })
          .lean()
          .exec();
        csvData = students.map((s) => {
          const doc = s as any;
          return {
            "Admission Number": doc.admissionNumber,
            "First Name":       doc.firstName,
            "Last Name":        doc.lastName,
            "Phone":            doc.phone,
            "Email":            doc.email ?? "",
            "Status":           doc.status,
            "Stream":           doc.stream ?? "",
            "Board":            doc.board ?? "",
            "Guardian Name":    doc.guardianName ?? "",
            "Guardian Phone":   doc.guardianPhone ?? "",
            "Admission Date":   doc.admissionDate
              ? new Date(doc.admissionDate as string).toLocaleDateString("en-IN")
              : "",
            "Created At":       new Date((doc.createdAt as string)).toLocaleDateString("en-IN"),
          };
        });
        filename = "students";
        break;
      }

      case "leads": {
        const leads = await LeadModel.find(withInstituteScope(ctx, {}))
          .sort({ createdAt: -1 })
          .lean()
          .exec();
        csvData = leads.map((l) => {
          const doc = l as any;
          return {
            "Name":       doc.name,
            "Phone":      doc.phone,
            "Email":      doc.email ?? "",
            "Course":     doc.course ?? "",
            "Source":     doc.source,
            "Status":     doc.status,
            "Score":      doc.score,
            "Notes":      doc.notes ?? "",
            "Created At": new Date((doc.createdAt as string)).toLocaleDateString("en-IN"),
          };
        });
        filename = "leads";
        break;
      }

      case "fees": {
        const fees = await StudentFeeModel.find(withInstituteScope(ctx, {}))
          .populate("studentId", "firstName lastName admissionNumber phone")
          .sort({ updatedAt: -1 })
          .lean()
          .exec();
        csvData = fees.map((f) => {
          const doc  = f as any;
          const student = doc.studentId as any;
          return {
            "Student Name":      student ? `${student.firstName} ${student.lastName}` : "",
            "Admission Number":  student?.admissionNumber ?? "",
            "Phone":             student?.phone ?? "",
            "Total Fee":         doc.netPayable,
            "Paid":              doc.paidAmount,
            "Due":               doc.dueAmount,
            "Status":            doc.status,
            "Academic Year":     doc.academicYear,
          };
        });
        filename = "fee-collection";
        break;
      }

      case "attendance": {
        filename = "attendance";
        csvData = [{ note: "Use the Attendance Print feature for detailed attendance reports." }];
        break;
      }

      default:
        throw ApiError.BadRequest("Invalid export type. Use: students, leads, fees, attendance");
    }

    const csv = arrayToCsv(csvData);
    const dateStr = new Date().toISOString().slice(0, 10);

    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}-${dateStr}.csv"`,
      },
    });
  });
}
