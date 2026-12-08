import mongoose from "mongoose";
import { AuthenticatedContext } from "./auth";
import {
  StudentFeeModel,
  ExamModel,
  FollowUpModel,
  LeadModel,
  AttendanceModel,
  AnnouncementModel,
  MembershipModel,
  NotificationModel,
  NotificationType,
  NotificationSeverity,
} from "./models";
import { withInstituteScope } from "./tenant";
import { ensureMongoConnected } from "./db";

export interface NotificationItem {
  id: string;
  type: "fee_defaulter" | "overdue_followup" | "upcoming_exam" | "low_attendance" | "announcement" | "new_lead";
  title: string;
  message: string;
  severity: "info" | "warning" | "danger" | "success";
  link?: string;
  createdAt: string;
  read: boolean;
}

function generateId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export async function getNotifications(
  ctx: AuthenticatedContext
): Promise<NotificationItem[]> {
  await ensureMongoConnected();
  const instituteId = ctx.institute._id;
  const notifications: NotificationItem[] = [];

  // 1. Fee defaulters
  const defaulterCount = await StudentFeeModel.countDocuments(
    withInstituteScope(ctx, { dueAmount: { $gt: 0 }, status: { $in: ["overdue", "partial", "unpaid"] } })
  ).exec();

  if (defaulterCount > 0) {
    notifications.push({
      id: generateId(),
      type: "fee_defaulter",
      title: `${defaulterCount} Fee Defaulters`,
      message: `${defaulterCount} student(s) have pending fee payments.`,
      severity: "warning",
      link: "/fees",
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  // 2. Overdue follow-ups
  const overdueFollowUps = await FollowUpModel.countDocuments(
    withInstituteScope(ctx, { status: "pending", scheduledAt: { $lt: new Date() } })
  ).exec();

  if (overdueFollowUps > 0) {
    notifications.push({
      id: generateId(),
      type: "overdue_followup",
      title: `${overdueFollowUps} Overdue Follow-ups`,
      message: `${overdueFollowUps} follow-up(s) are past their scheduled date.`,
      severity: "danger",
      link: "/leads",
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  // 3. Upcoming exams (next 7 days)
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const upcomingExams = await ExamModel.countDocuments(
    withInstituteScope(ctx, { examDate: { $gte: new Date(), $lte: nextWeek } })
  ).exec();

  if (upcomingExams > 0) {
    notifications.push({
      id: generateId(),
      type: "upcoming_exam",
      title: `${upcomingExams} Upcoming Exams`,
      message: `${upcomingExams} exam(s) scheduled in the next 7 days.`,
      severity: "info",
      link: "/exams",
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  // 4. Recent announcements
  const recentAnnouncements = await AnnouncementModel.countDocuments(
    withInstituteScope(ctx, {
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    })
  ).exec();

  if (recentAnnouncements > 0) {
    notifications.push({
      id: generateId(),
      type: "announcement",
      title: `${recentAnnouncements} New Announcement(s)`,
      message: `${recentAnnouncements} announcement(s) posted in the last 24 hours.`,
      severity: "info",
      link: "/announcements",
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  // 5. New leads today
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const newLeadsToday = await LeadModel.countDocuments(
    withInstituteScope(ctx, { createdAt: { $gte: todayStart } })
  ).exec();

  if (newLeadsToday > 0) {
    notifications.push({
      id: generateId(),
      type: "new_lead",
      title: `${newLeadsToday} New Leads Today`,
      message: `${newLeadsToday} new lead(s) received today.`,
      severity: "success",
      link: "/leads",
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  return notifications.sort((a, b) => {
    const severityOrder: Record<string, number> = { danger: 0, warning: 1, info: 2, success: 3 };
    return (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4);
  });
}

export async function getNotificationCounts(
  ctx: AuthenticatedContext
): Promise<{ total: number; defaulterCount: number; overdueFollowUps: number; upcomingExams: number }> {
  await ensureMongoConnected();

  const [defaulterCount, overdueFollowUps, upcomingExams] = await Promise.all([
    StudentFeeModel.countDocuments(
      withInstituteScope(ctx, { dueAmount: { $gt: 0 }, status: { $in: ["overdue", "partial", "unpaid"] } })
    ),
    FollowUpModel.countDocuments(
      withInstituteScope(ctx, { status: "pending", scheduledAt: { $lt: new Date() } })
    ),
    ExamModel.countDocuments(
      withInstituteScope(ctx, {
        examDate: { $gte: new Date(), $lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
      })
    ),
  ]);

  return {
    total: defaulterCount + overdueFollowUps + upcomingExams,
    defaulterCount,
    overdueFollowUps,
    upcomingExams,
  };
}

// ── Persisted notifications ──────────────────────────────────────────────────

export interface CreateNotificationPayload {
  instituteId: string | mongoose.Types.ObjectId;
  recipientUserId: string | mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  severity?: NotificationSeverity;
  link?: string;
}

export async function createNotification(
  payload: CreateNotificationPayload
): Promise<void> {
  await ensureMongoConnected();
  await NotificationModel.create({
    instituteId: payload.instituteId,
    recipientUserId: payload.recipientUserId,
    type: payload.type,
    title: payload.title,
    message: payload.message,
    severity: payload.severity ?? "info",
    ...(payload.link ? { link: payload.link } : {}),
  });
}

export async function createNotificationsForInstituteStaff(
  instituteId: string | mongoose.Types.ObjectId,
  payload: Omit<CreateNotificationPayload, "instituteId" | "recipientUserId">
): Promise<void> {
  await ensureMongoConnected();
  const staff = await MembershipModel.find({
    instituteId,
    role: { $in: ["institute_owner", "admin"] },
    status: "active",
  })
    .select("userId")
    .lean<{ userId: mongoose.Types.ObjectId }[]>();

  await Promise.all(
    staff.map((m) =>
      createNotification({
        ...payload,
        instituteId,
        recipientUserId: m.userId,
      })
    )
  );
}

export async function markNotificationsRead(
  userId: string | mongoose.Types.ObjectId,
  ids?: (string | mongoose.Types.ObjectId)[]
): Promise<number> {
  await ensureMongoConnected();
  const res = await NotificationModel.updateMany(
    {
      recipientUserId: userId,
      readAt: null,
      ...(ids?.length ? { _id: { $in: ids } } : {}),
    },
    { $set: { readAt: new Date() } }
  );
  return res.modifiedCount;
}

export async function getPersistedNotifications(
  userId: string | mongoose.Types.ObjectId,
  limit = 20,
  unreadOnly = false
) {
  await ensureMongoConnected();
  return NotificationModel.find({
    recipientUserId: userId,
    ...(unreadOnly ? { readAt: null } : {}),
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

export async function countUnreadNotifications(
  userId: string | mongoose.Types.ObjectId
): Promise<number> {
  await ensureMongoConnected();
  return NotificationModel.countDocuments({
    recipientUserId: userId,
    readAt: null,
  });
}
