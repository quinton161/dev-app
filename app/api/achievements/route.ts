import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { isAcademicStaff } from "@/src/lib/instructor-access";
import { activeHubFilter } from "@/src/lib/hub-access";

const achievementSchema = z.object({
  studentId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(1000).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const url = new URL(request.url);
  const studentId = url.searchParams.get("studentId");

  const hubFilter = await activeHubFilter(session);
  const studentScope =
    session.user.role === UserRole.STUDENT
      ? { userId: session.user.id }
      : session.user.role === UserRole.INSTRUCTOR
        ? {
            enrollments: {
              some: {
                cohort: {
                  instructor: { userId: session.user.id },
                  ...hubFilter,
                },
              },
            },
          }
        : {};
  const where = {
    student: {
      ...studentScope,
      ...(Object.keys(hubFilter).length ? { user: hubFilter } : {}),
    },
  };

  try {
    const achievements = await prisma.achievement.findMany({
      where: { ...where, ...(studentId ? { studentId } : {}) },
      orderBy: { awardedAt: "desc" },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        awardedBy: { select: { firstName: true, lastName: true } },
      },
    });

    return NextResponse.json(achievements);
  } catch (error) {
    console.error("Achievement list error:", error);
    return NextResponse.json(
      { message: "Unable to load achievements." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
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
      { message: "You are not allowed to record achievements." },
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

  const validation = achievementSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Please check the achievement details." },
      { status: 400 },
    );
  }

  const { studentId, title, description } = validation.data;

  try {
    const hubFilter = await activeHubFilter(session);
    const student = await prisma.student.findFirst({
      where: {
        id: studentId,
        ...(Object.keys(hubFilter).length ? { user: hubFilter } : {}),
      },
      select: { id: true },
    });
    if (!student) {
      return NextResponse.json(
        { message: "Student not found." },
        { status: 404 },
      );
    }

    if (session.user.role === UserRole.INSTRUCTOR) {
      const teaches = await prisma.enrollment.findFirst({
        where: {
          studentId,
          cohort: {
            instructor: { userId: session.user.id },
            ...hubFilter,
          },
        },
        select: { id: true },
      });
      if (!teaches) {
        return NextResponse.json(
          { message: "This student is not in one of your cohorts." },
          { status: 403 },
        );
      }
    }

    const achievement = await prisma.achievement.create({
      data: {
        studentId,
        title,
        description: description ?? null,
        awardedById: session.user.id,
      },
      select: { id: true, title: true, awardedAt: true },
    });

    return NextResponse.json(
      { message: "Achievement recorded.", achievement },
      { status: 201 },
    );
  } catch (error) {
    console.error("Achievement creation error:", error);
    return NextResponse.json(
      { message: "Unable to record the achievement." },
      { status: 500 },
    );
  }
}
