import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { scopedCohortIds } from "@/src/lib/instructor-access";
import { syncAcademicAlerts } from "@/src/lib/academic-alerts";
import { activeHubId } from "@/src/lib/hub-access";
import {
  markAllNotificationsRead,
  markNotificationRead,
  notificationCategories,
  notificationsForUser,
} from "@/src/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * Alert generation walks real academic records, so it is throttled per user
 * instead of running on every shell refresh.
 */
const lastAlertSync = new Map<string, number>();
const ALERT_SYNC_INTERVAL_MS = 5 * 60_000;

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  try {
    const role = session.user.role as UserRole;

    // Academic alerts are derived from live records. Generating them on read
    // keeps them current without a background worker, and the dedupe key makes
    // repeated reads idempotent.
    const lastSync = lastAlertSync.get(session.user.id) ?? 0;
    if (
      (role === UserRole.INSTRUCTOR ||
        role === UserRole.ADMIN ||
        role === UserRole.SUPER_ADMIN ||
        role === UserRole.ACADEMIC_COORDINATOR) &&
      Date.now() - lastSync > ALERT_SYNC_INTERVAL_MS
    ) {
      lastAlertSync.set(session.user.id, Date.now());
      const hubId = await activeHubId(session);
      const cohortIds = await scopedCohortIds(
        role,
        session.user.id,
        hubId,
      );
      await syncAcademicAlerts({
        cohortIds,
        hubId,
        alsoNotifyManagers:
          role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN,
      });
    }

    const data = await notificationsForUser(session.user.id);

    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Notification error:", error);
    return NextResponse.json(
      { message: "Unable to load notifications." },
      { status: 500 },
    );
  }
}

const patchSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  markAllRead: z.boolean().optional(),
  category: z.enum(notificationCategories).optional(),
});

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = patchSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose a notification to update." },
      { status: 400 },
    );
  }

  const { notificationId, markAllRead, category } = validation.data;

  try {
    if (markAllRead) {
      const updated = await markAllNotificationsRead(
        session.user.id,
        category,
      );
      return NextResponse.json({
        message:
          updated === 0
            ? "You were already up to date."
            : `Marked ${updated} notification${updated === 1 ? "" : "s"} as read.`,
        updated,
      });
    }

    if (!notificationId) {
      return NextResponse.json(
        { message: "Choose a notification to update." },
        { status: 400 },
      );
    }

    const updated = await markNotificationRead(
      session.user.id,
      notificationId,
    );

    if (!updated) {
      return NextResponse.json(
        { message: "Notification not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ message: "Notification marked as read." });
  } catch (error) {
    console.error("Notification update error:", error);
    return NextResponse.json(
      { message: "Unable to update notifications." },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  try {
    const result = await prisma.notification.deleteMany({
      where: { userId: session.user.id, readAt: { not: null } },
    });

    return NextResponse.json({
      message:
        result.count === 0
          ? "There are no read notifications to clear."
          : `Cleared ${result.count} read notification${result.count === 1 ? "" : "s"}.`,
      cleared: result.count,
    });
  } catch (error) {
    console.error("Notification clear error:", error);
    return NextResponse.json(
      { message: "Unable to clear notifications." },
      { status: 500 },
    );
  }
}
