import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { instructorProjectAssessmentWhere } from "@/src/lib/student-record-access";
import { activeHubId } from "@/src/lib/hub-access";

export async function GET(request: Request) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { session } = authorization;
  const url = new URL(request.url);
  const studentId = url.searchParams.get("studentId");
  const hubId = await activeHubId(session);

  // Instructors see projects from their own cohorts and from students who are
  // not placed in a cohort yet, so no submission goes unseen.
  const scope =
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

  try {
    const assessments = await prisma.projectAssessment.findMany({
      where: {
        ...(studentId ? { studentId } : {}),
        ...scope,
      },
      orderBy: { createdAt: "desc" },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    return NextResponse.json(assessments);
  } catch (error) {
    console.error("Project assessment list error:", error);
    return NextResponse.json(
      { message: "Unable to load project assessments." },
      { status: 500 },
    );
  }
}
