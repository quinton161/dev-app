import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { canActOnCohort, isAcademicStaff } from "@/src/lib/instructor-access";
import { notifyGradeReleased } from "@/src/lib/notifications";
import { activeHubId } from "@/src/lib/hub-access";

const gradeSchema = z.object({
  score: z.coerce.number().min(0).max(1000),
  feedback: z.string().trim().max(4000).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ submissionId: string }> },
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
      { message: "You are not allowed to mark submissions." },
      { status: 403 },
    );
  }

  const { submissionId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = gradeSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Enter a valid score." },
      { status: 400 },
    );
  }

  try {
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: {
        id: true,
        assignment: {
          select: { title: true, maxScore: true, cohortId: true },
        },
      },
    });

    if (!submission) {
      return NextResponse.json(
        { message: "Submission not found." },
        { status: 404 },
      );
    }

    const allowed = await canActOnCohort(
      session.user.role,
      session.user.id,
      submission.assignment.cohortId,
      await activeHubId(session),
    );
    if (!allowed) {
      return NextResponse.json(
        { message: "This submission belongs to another instructor's cohort." },
        { status: 403 },
      );
    }

    const { score, feedback } = validation.data;
    if (score > submission.assignment.maxScore) {
      return NextResponse.json(
        {
          message: `The score cannot exceed the maximum of ${submission.assignment.maxScore}.`,
        },
        { status: 400 },
      );
    }

    const grade = await prisma.$transaction(async (tx) => {
      const saved = await tx.grade.upsert({
        where: { submissionId },
        create: {
          submissionId,
          score,
          maxScore: submission.assignment.maxScore,
          feedback: feedback ?? null,
          gradedById: session.user.id,
        },
        update: {
          score,
          maxScore: submission.assignment.maxScore,
          feedback: feedback ?? null,
          gradedById: session.user.id,
          gradedAt: new Date(),
        },
      });

      await tx.submission.update({
        where: { id: submissionId },
        data: { status: "GRADED" },
      });

      return saved;
    });

    await notifyGradeReleased(submissionId);

    return NextResponse.json({
      message: `Marked ${score}/${submission.assignment.maxScore} for ${submission.assignment.title}.`,
      grade: { id: grade.id, score: grade.score, maxScore: grade.maxScore },
    });
  } catch (error) {
    console.error("Submission marking error:", error);
    return NextResponse.json(
      { message: "Unable to save the mark." },
      { status: 500 },
    );
  }
}
