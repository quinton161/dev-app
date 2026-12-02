import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  canManageAssignments,
  visibleAssignmentWhere,
} from "@/src/lib/assignment-access";
import { notifyAssignmentPublished } from "@/src/lib/notifications";
import { activeHubId } from "@/src/lib/hub-access";

const createSchema = z.object({
  cohortId: z.string().trim().min(1),
  curriculumId: z.string().trim().min(1).optional(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(4000).optional(),
  kind: z.enum(["ASSIGNMENT", "WEEKLY_TEST", "PROJECT"]),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  maxScore: z.coerce.number().int().min(1).max(1000).default(100),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  try {
    const assignments = await prisma.assignment.findMany({
      where: visibleAssignmentWhere(
        session.user.role,
        session.user.id,
        await activeHubId(session),
      ),
      orderBy: [{ dueAt: "asc" }],
      include: {
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true, code: true } },
        submissions: {
          select: {
            id: true,
            studentId: true,
            status: true,
            submittedAt: true,
            grade: { select: { score: true, maxScore: true } },
          },
        },
      },
    });

    return NextResponse.json(assignments);
  } catch (error) {
    console.error("Assignment list error:", error);
    return NextResponse.json(
      { message: "Unable to load assessments." },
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

  if (!canManageAssignments(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to create assessments." },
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

  const validation = createSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the assessment details.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { cohortId, curriculumId, title, description, kind, dueDate, maxScore, status } =
    validation.data;

  const dueAt = new Date(`${dueDate}T23:59:00.000Z`);
  if (Number.isNaN(dueAt.getTime()) || dueAt.toISOString().slice(0, 10) !== dueDate) {
    return NextResponse.json(
      { message: "Due date must be a valid date." },
      { status: 400 },
    );
  }

  if (kind === "WEEKLY_TEST" && dueAt.getUTCDay() !== 5) {
    return NextResponse.json(
      { message: "Weekly tests must be scheduled on a Friday." },
      { status: 400 },
    );
  }

  try {
    const selectedHubId = await activeHubId(session);
    const cohort = await prisma.cohort.findFirst({
      where: {
        id: cohortId,
        ...(selectedHubId ? { hubId: selectedHubId } : {}),
      },
      select: { id: true, hubId: true, instructorId: true, instructor: { select: { userId: true } } },
    });

    if (!cohort) {
      return NextResponse.json({ message: "Cohort not found." }, { status: 404 });
    }

    if (
      session.user.role === UserRole.INSTRUCTOR &&
      cohort.instructor?.userId !== session.user.id
    ) {
      return NextResponse.json(
        { message: "You can only create assessments for your own cohorts." },
        { status: 403 },
      );
    }

    if (curriculumId) {
      const curriculum = await prisma.curriculum.findFirst({
        where: { id: curriculumId, hubId: cohort.hubId },
        select: { id: true, isActive: true },
      });
      if (!curriculum) {
        return NextResponse.json(
          { message: "Curriculum not found." },
          { status: 404 },
        );
      }
    }

    const assignment = await prisma.assignment.create({
      data: {
        cohortId,
        curriculumId: curriculumId ?? null,
        createdById: session.user.id,
        title,
        description: description ?? null,
        kind,
        status,
        dueAt,
        maxScore,
      },
      include: {
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true, code: true } },
      },
    });

    if (status === "PUBLISHED") {
      await notifyAssignmentPublished(assignment.id);
    }

    return NextResponse.json(
      {
        message:
          status === "PUBLISHED"
            ? "Assessment published to the cohort."
            : "Assessment saved as a draft.",
        assignment,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Assignment creation error:", error);
    return NextResponse.json(
      { message: "Unable to create the assessment." },
      { status: 500 },
    );
  }
}
