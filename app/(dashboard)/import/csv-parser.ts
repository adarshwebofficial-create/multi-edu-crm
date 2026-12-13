import type { ColumnMapping } from "./types";

/**
 * Pure RFC 4180 CSV parser.
 * Returns a 2-D array of raw string values (first row = headers).
 * Handles quoted fields (commas inside quotes preserved, "" = literal quote).
 */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  // Normalize line endings
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  let pos = 0;
  const len = lines.length;

  while (pos <= len) {
    const row: string[] = [];
    // Parse one row
    while (pos <= len) {
      if (lines[pos] === '"') {
        // Quoted field
        pos++; // skip opening quote
        let field = "";
        while (pos <= len) {
          if (lines[pos] === '"') {
            if (lines[pos + 1] === '"') {
              // Escaped quote
              field += '"';
              pos += 2;
            } else {
              // Closing quote
              pos++;
              break;
            }
          } else if (pos === len) {
            // EOF inside quoted field
            break;
          } else {
            field += lines[pos];
            pos++;
          }
        }
        row.push(field);
        // After closing quote, expect comma or newline or EOF
        if (lines[pos] === ",") {
          pos++;
        } else if (lines[pos] === "\n" || pos === len) {
          pos++;
          break;
        }
      } else {
        // Unquoted field
        let field = "";
        while (pos <= len) {
          const ch = lines[pos];
          if (ch === "," || ch === "\n" || pos === len) {
            break;
          }
          field += ch;
          pos++;
        }
        row.push(field.trimEnd()); // trim trailing \r if any
        if (lines[pos] === ",") {
          pos++;
        } else if (lines[pos] === "\n" || pos === len) {
          pos++;
          break;
        }
      }
    }
    // Skip completely empty rows
    if (row.length > 0 && !(row.length === 1 && row[0] === "")) {
      rows.push(row);
    }
    if (pos > len) break;
  }

  return rows;
}

/** Canonical field names for ImportStudentRow */
const CANONICAL_FIELDS = [
  "firstName",
  "lastName",
  "phone",
  "email",
  "guardianName",
  "guardianPhone",
  "admissionNumber",
  "batchName",
  "courseName",
  "totalFees",
  "paidAmount",
  "address",
] as const;

type CanonicalField = (typeof CANONICAL_FIELDS)[number];

/** Map of lowercase header variants to canonical field names */
const HEADER_MAP: Record<string, CanonicalField> = {
  // firstName
  name: "firstName",
  "first name": "firstName",
  firstname: "firstName",
  "first_name": "firstName",
  // lastName
  "last name": "lastName",
  lastname: "lastName",
  "last_name": "lastName",
  surname: "lastName",
  // phone
  phone: "phone",
  mobile: "phone",
  contact: "phone",
  "phone number": "phone",
  "mobile number": "phone",
  // email
  email: "email",
  "email address": "email",
  // guardianName
  guardian: "guardianName",
  "parent name": "guardianName",
  "guardian name": "guardianName",
  "father name": "guardianName",
  "father's name": "guardianName",
  // guardianPhone
  "guardian phone": "guardianPhone",
  "parent phone": "guardianPhone",
  "guardian mobile": "guardianPhone",
  "parent mobile": "guardianPhone",
  "father phone": "guardianPhone",
  // admissionNumber
  admission: "admissionNumber",
  "adm no": "admissionNumber",
  "admission no": "admissionNumber",
  "admission number": "admissionNumber",
  "adm number": "admissionNumber",
  "roll no": "admissionNumber",
  // batchName
  batch: "batchName",
  "batch name": "batchName",
  "class": "batchName",
  // courseName
  course: "courseName",
  "course name": "courseName",
  stream: "courseName",
  subject: "courseName",
  // totalFees
  "total fees": "totalFees",
  fees: "totalFees",
  total: "totalFees",
  "fee amount": "totalFees",
  "total fee": "totalFees",
  // paidAmount
  paid: "paidAmount",
  "paid amount": "paidAmount",
  "amount paid": "paidAmount",
  "payment": "paidAmount",
  // address
  address: "address",
  "home address": "address",
  "full address": "address",
};

/**
 * Auto-detect column mapping from an array of CSV headers.
 * Returns a ColumnMapping (header -> canonical field name).
 * Headers that cannot be matched are mapped to "" (skip).
 */
export function detectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  for (const header of headers) {
    const key = header.trim().toLowerCase();
    mapping[header] = HEADER_MAP[key] ?? "";
  }
  return mapping;
}
