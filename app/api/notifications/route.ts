import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { withApiHandler, ApiError } from "@/lib/server/errors";
import { requireAuthWithOnboarding } from "@/lib/server/auth";
import {
  getNotifications,
  getNotificationCounts,
  getPersistedNotifications,
  countUnreadNotifications,
  markNotificationsRead,
} from "@/lib/server/notification-service";

const READ_ROLES = [
  "institute_owner",
  "admin",
  "counselor",
  "teacher",
  "accountant",
  "super_admin",
  "student",
];

export async function GET(_req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to view notifications.");
    }
    const url = new URL(_req.url);
    const counts = url.searchParams.get("counts");
    const mode = url.searchParams.get("mode") ?? "persisted";
    const legacy = url.searchParams.get("legacy");
    const unread = url.searchParams.get("unread") === "true";
    const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit")) || 20));

    // Legacy derived-notification path (backward compat).
    if (counts === "true" || mode === "legacy" || legacy === "true") {
      if (counts === "true") {
        return getNotificationCounts(ctx);
      }
      return getNotifications(ctx);
    }

    const [items, unreadCount] = await Promise.all([
      getPersistedNotifications(ctx.user._id, limit, unread),
      countUnreadNotifications(ctx.user._id),
    ]);

    return {
      notifications: items.map((doc) => ({
        id: String(doc._id),
        type: doc.type,
        title: doc.title,
        message: doc.message,
        severity: doc.severity,
        link: doc.link || null,
        readAt: doc.readAt ? new Date(doc.readAt).toISOString() : null,
        createdAt: new Date(doc.createdAt).toISOString(),
        read: !!doc.readAt,
      })),
      unreadCount,
    };
  });
}

export async function PATCH(req: NextRequest) {
  return withApiHandler(async () => {
    const ctx = await requireAuthWithOnboarding();
    if (!READ_ROLES.includes(ctx.role)) {
      throw ApiError.Forbidden("You do not have permission to update notifications.");
    }

    let body: { ids?: string[] };
    try {
      body = await req.json();
    } catch {
      throw ApiError.BadRequest("Invalid JSON body.");
    }

    const ids = Array.isArray(body.ids) ? body.ids : undefined;
    if (ids) {
      for (const id of ids) {
        if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
          throw ApiError.BadRequest("One or more notification ids are invalid.");
        }
      }
    }

    const updated = await markNotificationsRead(ctx.user._id, ids);
    return { updated };
  });
}
