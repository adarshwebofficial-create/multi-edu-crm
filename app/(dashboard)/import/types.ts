// Shared types for the student import wizard

export interface ImportStudentRow {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  guardianName?: string;
  guardianPhone?: string;
  admissionNumber?: string;
  batchName?: string;
  courseName?: string;
  totalFees?: string;
  paidAmount?: string;
  dueAmount?: string;
  address?: string;
}

/** Maps a CSV header string to a canonical ImportStudentRow field name. */
export type ColumnMapping = Record<string, string>;

export interface ValidationError {
  rowIndex: number;
  field: string;
  message: string;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
}
