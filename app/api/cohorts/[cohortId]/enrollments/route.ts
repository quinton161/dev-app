import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { canManageCohorts } from "@/src/lib/cohort-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

const enrollmentSchema = z.object({
  studentId: z.string().trim().min(1).max(191),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ cohortId: string }> },
) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!canManageCohorts(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to manage cohort enrollments." },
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

  const validation = enrollmentSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose a valid student." },
      { status: 400 },
    );
  }

  const { cohortId } = await params;
  const { studentId } = validation.data;

  try {
    const [cohort, student] = await Promise.all([
      prisma.cohort.findFirst({
        where: { id: cohortId, ...(await activeHubFilter(session)) },
        select: { id: true, hubId: true },
      }),
      prisma.student.findFirst({
        where: {
          id: studentId,
          user: {
            isActive: true,
            role: "STUDENT",
            ...(await activeHubFilter(session)),
          },
        },
        select: { id: true, user: { select: { hubId: true } } },
      }),
    ]);

    if (!cohort) {
      return NextResponse.json(
        { message: "Cohort not found." },
        { status: 404 },
      );
    }

    if (!student || student.user.hubId !== cohort.hubId) {
      return NextResponse.json(
        { message: "Choose an active student account." },
        { status: 400 },
      );
    }

    const existing = await prisma.enrollment.findUnique({
      where: { studentId_cohortId: { studentId, cohortId } },
      select: { status: true },
    });

    if (existing?.status === "ACTIVE") {
      return NextResponse.json(
        { message: "That student is already enrolled in this cohort." },
        { status: 409 },
      );
    }

    await prisma.enrollment.upsert({
      where: { studentId_cohortId: { studentId, cohortId } },
      create: { studentId, cohortId, status: "ACTIVE" },
      update: { status: "ACTIVE", enrolledAt: new Date() },
    });

    return NextResponse.json(
      { message: "Student enrolled successfully." },
      { status: 201 },
    );
  } catch (error) {
    console.error("Cohort enrollment error:", error);
    return NextResponse.json(
      { message: "Unable to enroll the student." },
      { status: 500 },
    );
  }
}
