// ============================================================
// EXPECTO EDUCRM — MOCK DATA
// ============================================================
import type {
  Branch, User, Lead, Batch, Student, Faculty,
  FeeTemplate, StudentFee, AttendanceRecord,
  Exam, ExamResult, CommunicationTemplate, Notification,
  FeeDefaulter
} from "./types";

// ---- BRANCHES ----
export const branches: Branch[] = [
  { id: "b1", name: "Koramangala", city: "Bengaluru", address: "12th Cross, Koramangala, Bengaluru 560034", phone: "080-41234567", headCount: 312 },
  { id: "b2", name: "Jayanagar", city: "Bengaluru", address: "5th Block, Jayanagar, Bengaluru 560041", phone: "080-41234568", headCount: 218 },
  { id: "b3", name: "Malleshwaram", city: "Bengaluru", address: "15th Cross, Malleshwaram, Bengaluru 560055", phone: "080-41234569", headCount: 189 },
];

// ---- USERS ----
export const users: User[] = [
  { id: "u1", name: "Rajeev Sharma", email: "rajeev@expecto.online", phone: "9876543210", role: "super_admin", branchId: "b1", avatarInitials: "RS", joinedAt: "2022-01-10" },
  { id: "u2", name: "Priya Nair", email: "priya@expecto.online", phone: "9876543211", role: "admin", branchId: "b1", avatarInitials: "PN", joinedAt: "2022-03-15" },
  { id: "u3", name: "Ankit Verma", email: "ankit@expecto.online", phone: "9876543212", role: "counselor", branchId: "b1", avatarInitials: "AV", joinedAt: "2023-01-20" },
  { id: "u4", name: "Sunita Reddy", email: "sunita@expecto.online", phone: "9876543213", role: "counselor", branchId: "b1", avatarInitials: "SR", joinedAt: "2023-06-01" },
  { id: "u5", name: "Dr. Mohan Pillai", email: "mohan@expecto.online", phone: "9876543214", role: "teacher", branchId: "b1", avatarInitials: "MP", joinedAt: "2022-07-10" },
  { id: "u6", name: "Kavitha Iyer", email: "kavitha@expecto.online", phone: "9876543215", role: "teacher", branchId: "b1", avatarInitials: "KI", joinedAt: "2023-02-14" },
  { id: "u7", name: "Rahul Joshi", email: "rahul@expecto.online", phone: "9876543216", role: "accountant", branchId: "b1", avatarInitials: "RJ", joinedAt: "2022-11-01" },
];

// ---- FACULTY ----
export const faculty: Faculty[] = [
  { id: "f1", name: "Dr. Mohan Pillai", phone: "9876543214", email: "mohan@expecto.online", subjects: ["Physics", "Maths"], batchIds: ["bt1", "bt3"], weeklyHours: 18, joinedAt: "2022-07-10", branchId: "b1", avatarInitials: "MP", rating: 4.7 },
  { id: "f2", name: "Kavitha Iyer", phone: "9876543215", email: "kavitha@expecto.online", subjects: ["Chemistry", "Biology"], batchIds: ["bt2", "bt4"], weeklyHours: 16, joinedAt: "2023-02-14", branchId: "b1", avatarInitials: "KI", rating: 4.5 },
  { id: "f3", name: "Arun Kumar", phone: "9876543220", email: "arun@expecto.online", subjects: ["Maths"], batchIds: ["bt5"], weeklyHours: 20, joinedAt: "2021-06-01", branchId: "b1", avatarInitials: "AK", rating: 4.9 },
  { id: "f4", name: "Deepa Menon", phone: "9876543221", email: "deepa@expecto.online", subjects: ["English", "Social Science"], batchIds: ["bt6"], weeklyHours: 14, joinedAt: "2022-03-20", branchId: "b1", avatarInitials: "DM", rating: 4.3 },
];

// ---- BATCHES ----
export const batches: Batch[] = [
  { id: "bt1", name: "JEE Target 2025 — Morning", stream: "JEE Target", board: "CBSE", subjects: ["Physics", "Chemistry", "Maths"], facultyIds: ["f1", "f2"], schedule: [{ day: "Mon", startTime: "07:00", endTime: "09:00", subject: "Physics" }, { day: "Wed", startTime: "07:00", endTime: "09:00", subject: "Maths" }, { day: "Fri", startTime: "07:00", endTime: "09:00", subject: "Chemistry" }], capacity: 40, enrolled: 36, startDate: "2024-04-01", endDate: "2025-03-31", feeTemplateId: "ft1", branchId: "b1", status: "active" },
  { id: "bt2", name: "NEET Target 2025", stream: "NEET Target", board: "CBSE", subjects: ["Physics", "Chemistry", "Biology"], facultyIds: ["f1", "f2"], schedule: [{ day: "Tue", startTime: "14:00", endTime: "16:00", subject: "Biology" }, { day: "Thu", startTime: "14:00", endTime: "16:00", subject: "Chemistry" }, { day: "Sat", startTime: "10:00", endTime: "12:00", subject: "Physics" }], capacity: 35, enrolled: 28, startDate: "2024-04-01", endDate: "2025-03-31", feeTemplateId: "ft2", branchId: "b1", status: "active" },
  { id: "bt3", name: "Class 12 Science — Evening", stream: "Class 12 Science", board: "CBSE", subjects: ["Physics", "Chemistry", "Maths", "Biology"], facultyIds: ["f1", "f2"], schedule: [{ day: "Mon", startTime: "17:00", endTime: "19:00", subject: "Physics" }, { day: "Wed", startTime: "17:00", endTime: "19:00", subject: "Chemistry" }, { day: "Fri", startTime: "17:00", endTime: "19:00", subject: "Maths" }], capacity: 45, enrolled: 42, startDate: "2024-06-01", endDate: "2025-03-15", feeTemplateId: "ft3", branchId: "b1", status: "active" },
  { id: "bt4", name: "Class 10 Foundation", stream: "Class 10", board: "CBSE", subjects: ["Maths", "Science", "English"], facultyIds: ["f3", "f4"], schedule: [{ day: "Tue", startTime: "16:00", endTime: "18:00", subject: "Maths" }, { day: "Thu", startTime: "16:00", endTime: "18:00", subject: "Science" }, { day: "Sat", startTime: "14:00", endTime: "16:00", subject: "English" }], capacity: 50, enrolled: 38, startDate: "2024-06-01", endDate: "2025-03-15", feeTemplateId: "ft4", branchId: "b1", status: "active" },
  { id: "bt5", name: "JEE Foundation — Class 11", stream: "JEE Foundation", board: "CBSE", subjects: ["Physics", "Chemistry", "Maths"], facultyIds: ["f3"], schedule: [{ day: "Mon", startTime: "10:00", endTime: "12:00", subject: "Maths" }, { day: "Wed", startTime: "10:00", endTime: "12:00", subject: "Physics" }], capacity: 40, enrolled: 22, startDate: "2024-07-01", endDate: "2025-04-30", feeTemplateId: "ft1", branchId: "b1", status: "active" },
  { id: "bt6", name: "Class 9 All Subjects", stream: "Class 9", board: "CBSE", subjects: ["Maths", "Science", "English", "Social Science"], facultyIds: ["f4"], schedule: [{ day: "Mon", startTime: "15:00", endTime: "17:00", subject: "Maths" }, { day: "Thu", startTime: "15:00", endTime: "17:00", subject: "Science" }], capacity: 45, enrolled: 31, startDate: "2024-06-01", endDate: "2025-03-15", feeTemplateId: "ft4", branchId: "b1", status: "active" },
];

// ---- LEADS ----
export const leads: Lead[] = [
  { id: "l1", name: "Arjun Mehta", phone: "9881234567", parentPhone: "9881234560", email: "arjun@gmail.com", interestedStream: "JEE Target", board: "CBSE", currentClass: "11", source: "meta_ads", score: "hot", status: "demo_scheduled", assignedCounselorId: "u3", daysInStage: 2, createdAt: "2024-11-10", lastContactedAt: "2024-11-14", notes: "Very interested, parents are supportive. Father works in IT.", branchId: "b1" },
  { id: "l2", name: "Sneha Patel", phone: "9772345678", parentPhone: "9772345670", interestedStream: "NEET Target", board: "CBSE", currentClass: "11", source: "referral", score: "hot", status: "trial_class", assignedCounselorId: "u3", daysInStage: 1, createdAt: "2024-11-08", lastContactedAt: "2024-11-15", notes: "Referred by Rohan Patel (existing student). Doctor family.", branchId: "b1" },
  { id: "l3", name: "Karan Singh", phone: "9654321987", parentPhone: "9654321980", interestedStream: "Class 12 Science", board: "CBSE", currentClass: "11", source: "walk_in", score: "warm", status: "contacted", assignedCounselorId: "u4", daysInStage: 4, createdAt: "2024-11-05", lastContactedAt: "2024-11-12", notes: "Walk-in enquiry. Seemed hesitant about fees.", branchId: "b1" },
  { id: "l4", name: "Divya Krishnan", phone: "9543219876", parentPhone: "9543219870", interestedStream: "Class 10", board: "CBSE", currentClass: "9", source: "website", score: "warm", status: "new_enquiry", assignedCounselorId: "u3", daysInStage: 0, createdAt: "2024-11-15", lastContactedAt: "2024-11-15", notes: "Website form submission. Interested in Maths + Science.", branchId: "b1" },
  { id: "l5", name: "Rohan Das", phone: "9432108765", parentPhone: "9432108760", interestedStream: "JEE Foundation", board: "CBSE", currentClass: "10", source: "google_ads", score: "cold", status: "contacted", assignedCounselorId: "u4", daysInStage: 7, createdAt: "2024-11-01", lastContactedAt: "2024-11-08", notes: "Called twice, went to voicemail. WhatsApp delivered not read.", branchId: "b1" },
  { id: "l6", name: "Meera Nambiar", phone: "9321098654", parentPhone: "9321098650", interestedStream: "NEET Target", board: "CBSE", currentClass: "12", source: "whatsapp", score: "hot", status: "negotiation", assignedCounselorId: "u3", daysInStage: 3, createdAt: "2024-11-04", lastContactedAt: "2024-11-14", notes: "Negotiating on fee. Offered sibling discount (sister enrolled).", branchId: "b1" },
  { id: "l7", name: "Vikram Joshi", phone: "9210987543", parentPhone: "9210987540", interestedStream: "Class 11 Science", board: "ICSE", currentClass: "10", source: "referral", score: "warm", status: "demo_scheduled", assignedCounselorId: "u4", daysInStage: 2, createdAt: "2024-11-09", lastContactedAt: "2024-11-13", notes: "ICSE board. Check if we can accommodate.", branchId: "b1" },
  { id: "l8", name: "Aisha Khan", phone: "9109876432", parentPhone: "9109876430", interestedStream: "Class 12 Commerce", board: "CBSE", currentClass: "11", source: "meta_ads", score: "cold", status: "lost", assignedCounselorId: "u3", daysInStage: 12, createdAt: "2024-10-25", lastContactedAt: "2024-11-05", notes: "Joined another institute. Price was the deciding factor.", branchId: "b1" },
  { id: "l9", name: "Suresh Babu", phone: "9098765321", parentPhone: "9098765320", interestedStream: "JEE Target", board: "State", currentClass: "12", source: "walk_in", score: "hot", status: "enrolled", assignedCounselorId: "u4", daysInStage: 0, createdAt: "2024-10-28", lastContactedAt: "2024-11-12", notes: "Enrolled successfully. Paid first installment.", branchId: "b1" },
  { id: "l10", name: "Preethi Rao", phone: "8987654210", parentPhone: "8987654210", interestedStream: "Class 9", board: "CBSE", currentClass: "8", source: "referral", score: "warm", status: "new_enquiry", assignedCounselorId: "u3", daysInStage: 1, createdAt: "2024-11-14", lastContactedAt: "2024-11-14", notes: "Parent called for Class 9 batch details.", branchId: "b1" },
];

// ---- STUDENTS ----
export const students: Student[] = [
  { id: "s1", rollNumber: "EXP-2024-001", name: "Aarav Sharma", phone: "9876501001", email: "aarav@gmail.com", parentName: "Vijay Sharma", parentPhone: "9876501000", address: "12, MG Road, Bengaluru", batchId: "bt1", stream: "JEE Target", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 92, lastTestScore: 78, scoreTrend: "up", dropoutRisk: "none", dropoutScore: 12, admissionDate: "2024-04-05", branchId: "b1", avatarInitials: "AS", documents: [] },
  { id: "s2", rollNumber: "EXP-2024-002", name: "Riya Kapoor", phone: "9876502001", parentName: "Sunil Kapoor", parentPhone: "9876502000", address: "45, Koramangala 4th Block", batchId: "bt1", stream: "JEE Target", board: "CBSE", status: "active", feeStatus: "overdue", attendancePercent: 61, lastTestScore: 52, scoreTrend: "down", dropoutRisk: "high", dropoutScore: 78, admissionDate: "2024-04-05", branchId: "b1", avatarInitials: "RK", documents: [] },
  { id: "s3", rollNumber: "EXP-2024-003", name: "Ishaan Patel", phone: "9876503001", parentName: "Ramesh Patel", parentPhone: "9876503000", address: "78, Jayanagar 5th Block", batchId: "bt2", stream: "NEET Target", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 88, lastTestScore: 85, scoreTrend: "up", dropoutRisk: "none", dropoutScore: 8, admissionDate: "2024-04-10", branchId: "b1", avatarInitials: "IP", documents: [] },
  { id: "s4", rollNumber: "EXP-2024-004", name: "Ananya Nair", phone: "9876504001", parentName: "Krishnan Nair", parentPhone: "9876504000", address: "22, Malleshwaram 15th Cross", batchId: "bt2", stream: "NEET Target", board: "CBSE", status: "active", feeStatus: "partial", attendancePercent: 74, lastTestScore: 68, scoreTrend: "flat", dropoutRisk: "medium", dropoutScore: 45, admissionDate: "2024-04-10", branchId: "b1", avatarInitials: "AN", documents: [] },
  { id: "s5", rollNumber: "EXP-2024-005", name: "Dev Kumar", phone: "9876505001", parentName: "Suresh Kumar", parentPhone: "9876505000", address: "33, Indiranagar 100 Ft Road", batchId: "bt3", stream: "Class 12 Science", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 95, lastTestScore: 91, scoreTrend: "up", dropoutRisk: "none", dropoutScore: 5, admissionDate: "2024-06-05", branchId: "b1", avatarInitials: "DK", documents: [] },
  { id: "s6", rollNumber: "EXP-2024-006", name: "Priya Menon", phone: "9876506001", parentName: "Rajan Menon", parentPhone: "9876506000", address: "67, Basavanagudi", batchId: "bt3", stream: "Class 12 Science", board: "CBSE", status: "active", feeStatus: "overdue", attendancePercent: 58, lastTestScore: 45, scoreTrend: "down", dropoutRisk: "high", dropoutScore: 85, admissionDate: "2024-06-05", branchId: "b1", avatarInitials: "PM", documents: [] },
  { id: "s7", rollNumber: "EXP-2024-007", name: "Rohan Gupta", phone: "9876507001", parentName: "Anil Gupta", parentPhone: "9876507000", address: "89, Rajajinagar", batchId: "bt4", stream: "Class 10", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 82, lastTestScore: 76, scoreTrend: "flat", dropoutRisk: "low", dropoutScore: 22, admissionDate: "2024-06-10", branchId: "b1", avatarInitials: "RG", documents: [] },
  { id: "s8", rollNumber: "EXP-2024-008", name: "Zara Khan", phone: "9876508001", parentName: "Imran Khan", parentPhone: "9876508000", address: "11, Cox Town", batchId: "bt4", stream: "Class 10", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 90, lastTestScore: 82, scoreTrend: "up", dropoutRisk: "none", dropoutScore: 10, admissionDate: "2024-06-10", branchId: "b1", avatarInitials: "ZK", documents: [] },
  { id: "s9", rollNumber: "EXP-2024-009", name: "Siddharth Rao", phone: "9876509001", parentName: "Venkat Rao", parentPhone: "9876509000", address: "55, Whitefield", batchId: "bt1", stream: "JEE Target", board: "CBSE", status: "active", feeStatus: "pending", attendancePercent: 78, lastTestScore: 71, scoreTrend: "up", dropoutRisk: "low", dropoutScore: 28, admissionDate: "2024-04-15", branchId: "b1", avatarInitials: "SR", documents: [] },
  { id: "s10", rollNumber: "EXP-2024-010", name: "Meghna Iyer", phone: "9876510001", parentName: "Srinivasan Iyer", parentPhone: "9876510000", address: "34, Hebbal", batchId: "bt5", stream: "JEE Foundation", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 85, lastTestScore: 79, scoreTrend: "up", dropoutRisk: "none", dropoutScore: 15, admissionDate: "2024-07-05", branchId: "b1", avatarInitials: "MI", documents: [] },
  { id: "s11", rollNumber: "EXP-2024-011", name: "Tanmay Bhatt", phone: "9876511001", parentName: "Hemant Bhatt", parentPhone: "9876511000", address: "22, BTM Layout", batchId: "bt6", stream: "Class 9", board: "CBSE", status: "active", feeStatus: "paid", attendancePercent: 70, lastTestScore: 65, scoreTrend: "flat", dropoutRisk: "medium", dropoutScore: 38, admissionDate: "2024-06-12", branchId: "b1", avatarInitials: "TB", documents: [] },
  { id: "s12", rollNumber: "EXP-2024-012", name: "Lakshmi Devi", phone: "9876512001", parentName: "Murugan Devi", parentPhone: "9876512000", address: "77, Yelahanka", batchId: "bt2", stream: "NEET Target", board: "CBSE", status: "inactive", feeStatus: "overdue", attendancePercent: 45, lastTestScore: 38, scoreTrend: "down", dropoutRisk: "high", dropoutScore: 91, admissionDate: "2024-04-10", branchId: "b1", avatarInitials: "LD", documents: [] },
];

// ---- FEE TEMPLATES ----
export const feeTemplates: FeeTemplate[] = [
  { id: "ft1", name: "JEE Target — Annual", totalAmount: 85000, installments: [{ number: 1, amount: 35000, dueDate: "2024-04-01", label: "Admission" }, { number: 2, amount: 25000, dueDate: "2024-07-01", label: "Term 2" }, { number: 3, amount: 25000, dueDate: "2024-10-01", label: "Term 3" }], discountRules: [{ type: "sibling", label: "Sibling Discount", discountType: "percent", value: 10 }, { type: "early_bird", label: "Early Bird", discountType: "flat", value: 5000 }], branchId: "b1" },
  { id: "ft2", name: "NEET Target — Annual", totalAmount: 80000, installments: [{ number: 1, amount: 32000, dueDate: "2024-04-01", label: "Admission" }, { number: 2, amount: 24000, dueDate: "2024-07-01", label: "Term 2" }, { number: 3, amount: 24000, dueDate: "2024-10-01", label: "Term 3" }], discountRules: [{ type: "sibling", label: "Sibling Discount", discountType: "percent", value: 10 }], branchId: "b1" },
  { id: "ft3", name: "Class 11/12 Science", totalAmount: 45000, installments: [{ number: 1, amount: 20000, dueDate: "2024-06-01", label: "Admission" }, { number: 2, amount: 25000, dueDate: "2024-10-01", label: "Term 2" }], discountRules: [{ type: "scholarship", label: "Merit Scholarship", discountType: "percent", value: 15 }], branchId: "b1" },
  { id: "ft4", name: "Class 9/10 Foundation", totalAmount: 28000, installments: [{ number: 1, amount: 14000, dueDate: "2024-06-01", label: "Admission" }, { number: 2, amount: 14000, dueDate: "2024-10-01", label: "Term 2" }], discountRules: [{ type: "sibling", label: "Sibling Discount", discountType: "percent", value: 8 }], branchId: "b1" },
];

// ---- STUDENT FEES ----
export const studentFees: StudentFee[] = [
  { id: "sf1", studentId: "s1", templateId: "ft1", installments: [{ number: 1, label: "Admission", amount: 35000, dueDate: "2024-04-01", paidDate: "2024-04-02", status: "paid", receiptNumber: "RCP-001", paymentMode: "upi" }, { number: 2, label: "Term 2", amount: 25000, dueDate: "2024-07-01", paidDate: "2024-07-03", status: "paid", receiptNumber: "RCP-044", paymentMode: "bank_transfer" }, { number: 3, label: "Term 3", amount: 25000, dueDate: "2024-10-01", paidDate: "2024-10-05", status: "paid", receiptNumber: "RCP-112", paymentMode: "upi" }], totalAmount: 85000, paidAmount: 85000, pendingAmount: 0, branchId: "b1" },
  { id: "sf2", studentId: "s2", templateId: "ft1", installments: [{ number: 1, label: "Admission", amount: 35000, dueDate: "2024-04-01", paidDate: "2024-04-03", status: "paid", receiptNumber: "RCP-002", paymentMode: "cash" }, { number: 2, label: "Term 2", amount: 25000, dueDate: "2024-07-01", status: "overdue" }, { number: 3, label: "Term 3", amount: 25000, dueDate: "2024-10-01", status: "pending" }], totalAmount: 85000, paidAmount: 35000, pendingAmount: 50000, branchId: "b1" },
  { id: "sf3", studentId: "s3", templateId: "ft2", installments: [{ number: 1, label: "Admission", amount: 32000, dueDate: "2024-04-01", paidDate: "2024-04-01", status: "paid", receiptNumber: "RCP-003", paymentMode: "upi" }, { number: 2, label: "Term 2", amount: 24000, dueDate: "2024-07-01", paidDate: "2024-07-02", status: "paid", receiptNumber: "RCP-045", paymentMode: "upi" }, { number: 3, label: "Term 3", amount: 24000, dueDate: "2024-10-01", paidDate: "2024-10-01", status: "paid", receiptNumber: "RCP-113", paymentMode: "card" }], totalAmount: 80000, paidAmount: 80000, pendingAmount: 0, branchId: "b1" },
  { id: "sf6", studentId: "s6", templateId: "ft3", installments: [{ number: 1, label: "Admission", amount: 20000, dueDate: "2024-06-01", paidDate: "2024-06-02", status: "paid", receiptNumber: "RCP-050", paymentMode: "upi" }, { number: 2, label: "Term 2", amount: 25000, dueDate: "2024-10-01", status: "overdue" }], totalAmount: 45000, paidAmount: 20000, pendingAmount: 25000, branchId: "b1" },
];

// ---- FEE DEFAULTERS ----
export const feeDefaulters: FeeDefaulter[] = [
  { studentId: "s2", name: "Riya Kapoor", amount: 50000, daysOverdue: 45, phone: "9876502001", batchName: "JEE Target 2025 — Morning" },
  { studentId: "s6", name: "Priya Menon", amount: 25000, daysOverdue: 30, phone: "9876506001", batchName: "Class 12 Science — Evening" },
  { studentId: "s12", name: "Lakshmi Devi", amount: 48000, daysOverdue: 62, phone: "9876512001", batchName: "NEET Target 2025" },
  { studentId: "s4", name: "Ananya Nair", amount: 18000, daysOverdue: 15, phone: "9876504001", batchName: "NEET Target 2025" },
  { studentId: "s9", name: "Siddharth Rao", amount: 25000, daysOverdue: 10, phone: "9876509001", batchName: "JEE Target 2025 — Morning" },
];

// ---- EXAMS ----
export const exams: Exam[] = [
  { id: "e1", name: "Unit Test 1 — Physics", batchId: "bt1", subjects: ["Physics"], date: "2024-08-10", maxMarks: 100, weightage: 15, chaptersCovers: ["Kinematics", "Laws of Motion"], branchId: "b1" },
  { id: "e2", name: "Mid Term — JEE Target", batchId: "bt1", subjects: ["Physics", "Chemistry", "Maths"], date: "2024-09-20", maxMarks: 300, weightage: 30, chaptersCovers: ["Full Syllabus Term 1"], branchId: "b1" },
  { id: "e3", name: "Unit Test 1 — Biology", batchId: "bt2", subjects: ["Biology"], date: "2024-08-12", maxMarks: 100, weightage: 15, chaptersCovers: ["Cell Biology", "Genetics"], branchId: "b1" },
  { id: "e4", name: "Monthly Test — Nov", batchId: "bt3", subjects: ["Physics", "Chemistry", "Maths"], date: "2024-11-08", maxMarks: 150, weightage: 20, chaptersCovers: ["Electrostatics", "Organic Chemistry", "Calculus"], branchId: "b1" },
];

// ---- EXAM RESULTS ----
export const examResults: ExamResult[] = [
  { id: "er1", examId: "e2", studentId: "s1", marksObtained: 234, rank: 2, percentile: 94 },
  { id: "er2", examId: "e2", studentId: "s2", marksObtained: 156, rank: 8, percentile: 62 },
  { id: "er3", examId: "e2", studentId: "s9", marksObtained: 213, rank: 4, percentile: 85 },
  { id: "er4", examId: "e3", studentId: "s3", marksObtained: 85, rank: 1, percentile: 98 },
  { id: "er5", examId: "e3", studentId: "s4", marksObtained: 68, rank: 4, percentile: 76 },
  { id: "er6", examId: "e4", studentId: "s5", marksObtained: 137, rank: 1, percentile: 99 },
  { id: "er7", examId: "e4", studentId: "s6", marksObtained: 67, rank: 9, percentile: 38 },
];

// ---- COMMUNICATION TEMPLATES ----
export const communicationTemplates: CommunicationTemplate[] = [
  { id: "ct1", name: "Fee Reminder — 3 Days Overdue", category: "fee_reminder", channel: "whatsapp", body: "Dear {{parent_name}}, this is a gentle reminder that the fee of ₹{{amount}} for {{student_name}} is overdue by {{days}} days. Please pay at the earliest to avoid any disruption. Pay now: {{payment_link}}\n\nExpecto EduCRM", variables: ["parent_name", "amount", "student_name", "days", "payment_link"] },
  { id: "ct2", name: "Absent Alert — Same Day", category: "absent_alert", channel: "whatsapp", body: "Dear {{parent_name}}, {{student_name}} was marked absent for today's {{subject}} class ({{date}}). If this is unexpected, please contact us. — Expecto EduCRM", variables: ["parent_name", "student_name", "subject", "date"] },
  { id: "ct3", name: "Result Share — Test", category: "result_share", channel: "whatsapp", body: "🎓 {{student_name}} scored {{marks}}/{{max_marks}} in {{exam_name}}. Class Rank: {{rank}}. Keep up the great work! View detailed report: {{report_link}}", variables: ["student_name", "marks", "max_marks", "exam_name", "rank", "report_link"] },
  { id: "ct4", name: "General Announcement", category: "announcement", channel: "whatsapp", body: "📢 Dear Students & Parents,\n\n{{message}}\n\nFor queries, call {{phone}}.\n\n— Expecto Institute", variables: ["message", "phone"] },
];

// ---- NOTIFICATIONS ----
export const notifications: Notification[] = [
  { id: "n1", title: "Fee Overdue Alert", body: "5 students have fees overdue by more than 30 days totaling ₹1,46,000.", type: "danger", read: false, createdAt: "2024-11-15T09:00:00Z" },
  { id: "n2", title: "Dropout Risk Flagged", body: "Lakshmi Devi (NEET Target) has been flagged as high dropout risk.", type: "warning", read: false, createdAt: "2024-11-14T18:30:00Z" },
  { id: "n3", title: "New Lead — Preethi Rao", body: "New website enquiry for Class 9 batch assigned to Ankit Verma.", type: "info", read: false, createdAt: "2024-11-14T11:20:00Z" },
  { id: "n4", title: "Attendance Saved", body: "Attendance for JEE Target 2025 — Morning marked for Nov 15.", type: "success", read: true, createdAt: "2024-11-15T08:15:00Z" },
  { id: "n5", title: "Test Results Published", body: "Monthly Test — Nov results published for Class 12 Science batch.", type: "success", read: true, createdAt: "2024-11-12T16:00:00Z" },
];

// ---- DASHBOARD CHART DATA ----
export const revenueChartData = {
  labels: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
  collected: [412000, 528000, 486000, 614000, 572000, 498000],
  pending: [88000, 72000, 94000, 56000, 128000, 186000],
};

export const leadFunnelData = [
  { stage: "New Enquiry", count: 48, color: "#4C5C77" },
  { stage: "Contacted", count: 34, color: "#B6863C" },
  { stage: "Demo", count: 22, color: "#C9A66B" },
  { stage: "Trial", count: 15, color: "#1F6F54" },
  { stage: "Enrolled", count: 9, color: "#1F6F54" },
];

export const attendanceTrendData = {
  labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
  batches: {
    "JEE Target": [88, 84, 79, 82],
    "NEET Target": [91, 89, 87, 85],
    "Class 12 Science": [82, 78, 75, 77],
    "Class 10": [85, 87, 86, 88],
  },
};

export const scoreDistributionData = {
  labels: ["0-40", "41-60", "61-75", "76-90", "91-100"],
  counts: [2, 5, 8, 12, 4],
};
