import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { INSTITUTION_TIME_ZONE, formatTimeInZone } from "@/src/lib/time-zone";
import { checkInPhaseAt, lessonCheckInWindow } from "@/src/lib/lesson-schedule";

const checkInSchema = z.object({
  planItemId: z.string().trim().min(1),
});

/**
 * A student marks themselves present for a lesson they are enrolled in. The
 * server decides the status: PRESENT inside the first minutes of the lesson,
 * LATE afterwards, and nothing outside the check-in window.
 */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (session.user.role !== UserRole.STUDENT) {
    return NextResponse.json(
      { message: "Only students check themselves in." },
      { status: 403 },
    );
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

  const validation = checkInSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose the lesson you are checking in for." },
      { status: 400 },
    );
  }

  const student = await prisma.student.findUnique({
    where: { userId: session.user.id },
    select: {
      id: true,
      user: { select: { timeZone: true } },
    },
  });

  if (!student) {
    return NextResponse.json(
      { message: "Your account has no student record." },
      { status: 404 },
    );
  }

  const lesson = await prisma.teachingPlanItem.findUnique({
    where: { id: validation.data.planItemId },
    select: {
      id: true,
      date: true,
      isAssessment: true,
      startMinutes: true,
      endMinutes: true,
      startsAtUtc: true,
      endsAtUtc: true,
      timeZone: true,
      plan: {
        select: {
          status: true,
          cohortId: true,
          cohort: { select: { timeZone: true } },
        },
      },
    },
  });

  if (!lesson) {
    return NextResponse.json({ message: "Lesson not found." }, { status: 404 });
  }

  if (lesson.plan.status !== "APPROVED") {
    return NextResponse.json(
      { message: "This lesson is not on your approved timetable yet." },
      { status: 400 },
    );
  }

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      cohortId: lesson.plan.cohortId,
      studentId: student.id,
      status: "ACTIVE",
    },
    select: { id: true },
  });

  if (!enrollment) {
    return NextResponse.json(
      { message: "You are not enrolled in this cohort." },
      { status: 403 },
    );
  }

  const lessonZone =
    lesson.timeZone ||
    lesson.plan.cohort.timeZone ||
    INSTITUTION_TIME_ZONE;
  const displayZone = student.user.timeZone || INSTITUTION_TIME_ZONE;
  const window = lessonCheckInWindow(lesson, lessonZone);

  if (!window) {
    return NextResponse.json(
      { message: "This lesson has no check-in window yet." },
      { status: 400 },
    );
  }

  const now = new Date();
  const phase = checkInPhaseAt(now, window);

  if (phase === "NOT_OPEN") {
    return NextResponse.json(
      {
        message: `Check-in opens at ${formatTimeInZone(window.opensAt, displayZone)}.`,
      },
      { status: 400 },
    );
  }

  if (phase === "CLOSED") {
    return NextResponse.json(
      {
        message:
          "Check-in for this lesson has closed. Ask your instructor to record your attendance.",
      },
      { status: 400 },
    );
  }

  const existing = await prisma.attendance.findUnique({
    where: {
      planItemId_studentId: {
        planItemId: lesson.id,
        studentId: student.id,
      },
    },
    select: { checkedInAt: true, status: true },
  });

  if (existing?.checkedInAt) {
    return NextResponse.json({
      message: `You already checked in at ${formatTimeInZone(existing.checkedInAt, displayZone)}.`,
      status: existing.status,
      checkedInAt: existing.checkedInAt,
    });
  }

  const status = phase === "LATE" ? "LATE" : "PRESENT";
  const saved = await prisma.attendance.upsert({
    where: {
      planItemId_studentId: {
        planItemId: lesson.id,
        studentId: student.id,
      },
    },
    create: {
      planItemId: lesson.id,
      studentId: student.id,
      status,
      source: "CHECK_IN",
      checkedInAt: now,
    },
    update: {
      status,
      source: "CHECK_IN",
      checkedInAt: now,
    },
    select: { status: true, checkedInAt: true },
  });

  return NextResponse.json({
    message:
      status === "LATE"
        ? `Checked in at ${formatTimeInZone(saved.checkedInAt ?? now, displayZone)} — marked late.`
        : `Checked in at ${formatTimeInZone(saved.checkedInAt ?? now, displayZone)} — marked present.`,
    status: saved.status,
    checkedInAt: saved.checkedInAt,
  });
}
