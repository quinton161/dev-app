import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { isAcademicStaff } from "@/src/lib/instructor-access";
import { instructorProjectAssessmentWhere } from "@/src/lib/student-record-access";
import { activeHubId } from "@/src/lib/hub-access";
import {
  ProjectReviewError,
  analyzeProjectAssessment,
} from "@/src/lib/project-review";

export async function POST(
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

  // A staff member may record the scope for a submission that arrived before
  // scope was collected, so the code can still be checked against something.
  let scope: string | null = null;
  const body = (await request.json().catch(() => null)) as {
    scope?: unknown;
  } | null;
  if (body && typeof body.scope === "string") {
    const candidate = body.scope.trim();
    if (candidate.length > 0 && candidate.length < 20) {
      return NextResponse.json(
        {
          message:
            "Describe the project scope in at least 20 characters so the code can be checked against it.",
        },
        { status: 400 },
      );
    }
    scope = candidate.slice(0, 4_000) || null;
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
      select: { id: true, studentId: true },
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

    if (scope) {
      await prisma.projectAssessment.update({
        where: { id: assessmentId },
        data: { scope },
      });
    }

    const review = await analyzeProjectAssessment(assessmentId);

    return NextResponse.json({
      message: `AI review updated: ${review.filesReviewed.length} file${
        review.filesReviewed.length === 1 ? "" : "s"
      } checked against the project scope.`,
      review,
    });
  } catch (error) {
    if (error instanceof ProjectReviewError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }

    console.error("Project re-analysis error:", error);
    return NextResponse.json(
      { message: "Unable to analyse the project." },
      { status: 500 },
    );
  }
}
