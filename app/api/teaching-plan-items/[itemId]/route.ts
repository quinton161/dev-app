import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { canActOnCohort, isAcademicStaff } from "@/src/lib/instructor-access";
import { activeHubFilter, activeHubId } from "@/src/lib/hub-access";

const attendanceSchema = z.object({
  studentId: z.string().trim().min(1),
  status: z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]),
  note: z.string().trim().max(500).optional(),
});

const recordSchema = z.object({
  status: z.enum(["COMPLETED", "PARTIAL", "NOT_COMPLETED"]),
  topicsCovered: z.array(z.string().trim().min(1).max(300)).max(40).default([]),
  understanding: z.string().trim().max(2000).optional(),
  challenges: z.string().trim().max(2000).optional(),
  outstanding: z.string().trim().max(2000).optional(),
  deviation: z.string().trim().max(2000).optional(),
  attendance: z.array(attendanceSchema).max(300).default([]),
});

const planItemStatusByLesson = {
  COMPLETED: "COMPLETED",
  PARTIAL: "IN_PROGRESS",
  NOT_COMPLETED: "PLANNED",
} as const;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!isAcademicStaff(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to record lessons." },
      { status: 403 },
    );
  }

  const { itemId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = recordSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the lesson record.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = validation.data;

  if (data.status !== "COMPLETED" && !data.deviation?.trim()) {
    return NextResponse.json(
      {
        message:
          "Explain the difference between the planned and actual lesson when it is not fully completed.",
      },
      { status: 400 },
    );
  }

  try {
    const item = await prisma.teachingPlanItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        plan: {
          select: {
            cohortId: true,
            cohort: { select: { id: true } },
          },
        },
      },
    });

    if (!item) {
      return NextResponse.json({ message: "Lesson not found." }, { status: 404 });
    }

    const allowed = await canActOnCohort(
      session.user.role,
      session.user.id,
      item.plan.cohortId,
      await activeHubId(session),
    );
    if (!allowed) {
      return NextResponse.json(
        { message: "This lesson belongs to another instructor's cohort." },
        { status: 403 },
      );
    }

    const enrolled =
      data.attendance.length === 0
        ? []
        : await prisma.enrollment.findMany({
            where: {
              cohortId: item.plan.cohortId,
              studentId: { in: data.attendance.map((entry) => entry.studentId) },
            },
            select: { studentId: true },
          });
    const enrolledIds = new Set(enrolled.map((entry) => entry.studentId));
    const attendance = data.attendance.filter((entry) =>
      enrolledIds.has(entry.studentId),
    );

    const record = await prisma.$transaction(async (tx) => {
      const saved = await tx.lessonRecord.upsert({
        where: { planItemId: itemId },
        create: {
          planItemId: itemId,
          recordedById: session.user.id,
          status: data.status,
          topicsCovered: data.topicsCovered,
          understanding: data.understanding ?? null,
          challenges: data.challenges ?? null,
          outstanding: data.outstanding ?? null,
          deviation: data.deviation ?? null,
        },
        update: {
          recordedById: session.user.id,
          status: data.status,
          topicsCovered: data.topicsCovered,
          understanding: data.understanding ?? null,
          challenges: data.challenges ?? null,
          outstanding: data.outstanding ?? null,
          deviation: data.deviation ?? null,
          recordedAt: new Date(),
        },
      });

      await tx.teachingPlanItem.update({
        where: { id: itemId },
        data: { status: planItemStatusByLesson[data.status] },
      });

      for (const entry of attendance) {
        // A student's own check-in already belongs to this lesson, so the
        // saved record adopts that row instead of adding a second one.
        await tx.attendance.upsert({
          where: {
            planItemId_studentId: {
              planItemId: itemId,
              studentId: entry.studentId,
            },
          },
          create: {
            planItemId: itemId,
            lessonRecordId: saved.id,
            studentId: entry.studentId,
            status: entry.status,
            source: "INSTRUCTOR",
            note: entry.note ?? null,
          },
          update: {
            lessonRecordId: saved.id,
            status: entry.status,
            note: entry.note ?? null,
          },
        });
      }

      return saved;
    });

    return NextResponse.json({
      message: "Lesson record saved.",
      record: { id: record.id, status: record.status },
      attendanceSaved: attendance.length,
    });
  } catch (error) {
    console.error("Lesson record error:", error);
    return NextResponse.json(
      { message: "Unable to save the lesson record." },
      { status: 500 },
    );
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  if (session.user.role === UserRole.STUDENT) {
    return NextResponse.json(
      { message: "Students cannot read delivery records." },
      { status: 403 },
    );
  }

  const { itemId } = await params;

  const item = await prisma.teachingPlanItem.findFirst({
    where: {
      id: itemId,
      plan: { cohort: await activeHubFilter(session) },
    },
    select: { plan: { select: { cohortId: true } } },
  });
  if (!item) {
    return NextResponse.json({ message: "Lesson not found." }, { status: 404 });
  }
  const allowed = await canActOnCohort(
    session.user.role,
    session.user.id,
    item.plan.cohortId,
    await activeHubId(session),
  );
  if (!allowed) {
    return NextResponse.json(
      { message: "You are not allowed to view this lesson." },
      { status: 403 },
    );
  }

  const record = await prisma.lessonRecord.findUnique({
    where: { planItemId: itemId },
    include: {
      attendance: {
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
        },
      },
    },
  });

  return NextResponse.json(record);
}
