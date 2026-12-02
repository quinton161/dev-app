import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { isAcademicStaff } from "@/src/lib/instructor-access";
import { notifyProjectReviewed } from "@/src/lib/notifications";
import { instructorProjectAssessmentWhere } from "@/src/lib/student-record-access";
import { activeHubId } from "@/src/lib/hub-access";

const reviewSchema = z.object({
  instructorScore: z.coerce.number().min(0).max(100),
  instructorFeedback: z.string().trim().min(3).max(4000),
  overrideReason: z.string().trim().max(2000).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ assessmentId: string }> },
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
      { message: "You are not allowed to review projects." },
      { status: 403 },
    );
  }

  const { assessmentId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = reviewSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the review details.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const hubId = await activeHubId(session);
    const hubScope =
      session.user.role === UserRole.INSTRUCTOR
        ? instructorProjectAssessmentWhere(session.user.id, hubId)
        : hubId
          ? {
              OR: [
                { cohort: { hubId } },
                { student: { user: { hubId } } },
              ],
            }
          : {};
    const assessment = await prisma.projectAssessment.findFirst({
      where: { id: assessmentId, ...hubScope },
      select: {
        id: true,
        studentId: true,
        cohortId: true,
        assessmentJson: true,
        status: true,
      },
    });

    if (!assessment) {
      return NextResponse.json(
        { message: "Project assessment not found." },
        { status: 404 },
      );
    }

    if (session.user.role === UserRole.INSTRUCTOR) {
      const visible = await prisma.projectAssessment.findFirst({
        where: {
          id: assessmentId,
          ...instructorProjectAssessmentWhere(session.user.id, hubId),
        },
        select: { id: true },
      });
      if (!visible) {
        return NextResponse.json(
          { message: "This project is not part of your teaching load." },
          { status: 403 },
        );
      }
    }

    const { instructorScore, instructorFeedback, overrideReason } = validation.data;

    const reviewingCohortId =
      assessment.cohortId === null && session.user.role === UserRole.INSTRUCTOR
        ? ((await prisma.cohort.findFirst({
            where: {
              instructor: { userId: session.user.id },
              ...(hubId ? { hubId } : {}),
            },
            select: { id: true },
          }))?.id ?? null)
        : null;

    if (!assessment.assessmentJson && !overrideReason) {
      return NextResponse.json(
        {
          message:
            "This project has no AI analysis yet. Ask the student to resubmit the scope, retry the AI review, or explain your decision before approving.",
        },
        { status: 400 },
      );
    }

    const aiScore =
      assessment.assessmentJson &&
      typeof assessment.assessmentJson === "object" &&
      "overallScore" in assessment.assessmentJson &&
      typeof assessment.assessmentJson.overallScore === "number"
        ? assessment.assessmentJson.overallScore
        : null;

    if (aiScore !== null && aiScore !== instructorScore && !overrideReason) {
      return NextResponse.json(
        {
          message:
            "Explain why your score differs from the AI recommendation before saving.",
        },
        { status: 400 },
      );
    }

    const updated = await prisma.projectAssessment.update({
      where: { id: assessmentId },
      data: {
        instructorScore,
        instructorFeedback,
        overrideReason: overrideReason ?? null,
        reviewedById: session.user.id,
        reviewedAt: new Date(),
        status: "REVIEWED",
        // A project submitted before the student was placed in a cohort gets
        // attributed to the reviewing instructor's cohort, so it is recorded
        // under the teacher who assessed it.
        ...(assessment.cohortId === null && reviewingCohortId
          ? { cohortId: reviewingCohortId }
          : {}),
      },
      select: { id: true, status: true, instructorScore: true },
    });

    await notifyProjectReviewed(assessmentId);

    return NextResponse.json({
      message: `Project approved and released to the student with a final score of ${updated.instructorScore}/100.`,
      assessment: updated,
    });
  } catch (error) {
    console.error("Project review error:", error);
    return NextResponse.json(
      { message: "Unable to save the project review." },
      { status: 500 },
    );
  }
}
