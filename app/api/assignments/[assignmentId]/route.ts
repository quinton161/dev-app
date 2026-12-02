import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { canManageAssignments } from "@/src/lib/assignment-access";
import { activeHubFilter } from "@/src/lib/hub-access";

const updateSchema = z.object({
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ assignmentId: string }> },
) {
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
      { message: "You are not allowed to update assessments." },
      { status: 403 },
    );
  }

  const { assignmentId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = updateSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Unknown assessment status." },
      { status: 400 },
    );
  }

  try {
    const assignment = await prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        cohort: await activeHubFilter(session),
      },
      select: {
        id: true,
        cohort: {
          select: { instructorId: true, instructor: { select: { userId: true } } },
        },
      },
    });

    if (!assignment) {
      return NextResponse.json(
        { message: "Assessment not found." },
        { status: 404 },
      );
    }

    if (
      session.user.role === UserRole.INSTRUCTOR &&
      assignment.cohort.instructor?.userId !== session.user.id
    ) {
      return NextResponse.json(
        { message: "You can only update assessments for your own cohorts." },
        { status: 403 },
      );
    }

    const updated = await prisma.assignment.update({
      where: { id: assignmentId },
      data: { status: validation.data.status },
      select: { id: true, status: true },
    });

    return NextResponse.json({
      message:
        validation.data.status === "PUBLISHED"
          ? "Assessment published."
          : validation.data.status === "CLOSED"
            ? "Assessment closed."
            : "Assessment moved back to draft.",
      assignment: updated,
    });
  } catch (error) {
    console.error("Assignment update error:", error);
    return NextResponse.json(
      { message: "Unable to update the assessment." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ assignmentId: string }> },
) {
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
      { message: "You are not allowed to delete assessments." },
      { status: 403 },
    );
  }

  const { assignmentId } = await params;

  try {
    const assignment = await prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        cohort: await activeHubFilter(session),
      },
      select: {
        id: true,
        _count: { select: { submissions: true } },
        cohort: {
          select: { instructorId: true, instructor: { select: { userId: true } } },
        },
      },
    });

    if (!assignment) {
      return NextResponse.json(
        { message: "Assessment not found." },
        { status: 404 },
      );
    }

    if (
      session.user.role === UserRole.INSTRUCTOR &&
      assignment.cohort.instructor?.userId !== session.user.id
    ) {
      return NextResponse.json(
        { message: "You can only delete assessments for your own cohorts." },
        { status: 403 },
      );
    }

    if (assignment._count.submissions > 0) {
      return NextResponse.json(
        {
          message:
            "This assessment already has submissions. Close it instead of deleting it.",
        },
        { status: 409 },
      );
    }

    await prisma.assignment.delete({ where: { id: assignmentId } });

    return NextResponse.json({ message: "Draft assessment deleted." });
  } catch (error) {
    console.error("Assignment delete error:", error);
    return NextResponse.json(
      { message: "Unable to delete the assessment." },
      { status: 500 },
    );
  }
}
