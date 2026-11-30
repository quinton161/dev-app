import { NextResponse } from "next/server";
import { auth } from "../../auth";
import type { Session } from "next-auth";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "./password-policy";
import { isAcademicStaff } from "./instructor-access";
import { prisma } from "./prisma";

/** Staff-only access to lesson-plan uploads and their generated drafts. */
export async function requireLessonPlanStaff(): Promise<
  | { authorized: true; session: Session }
  | { authorized: false; response: NextResponse }
> {
  const session = await auth();

  if (!session?.user) {
    return {
      authorized: false,
      response: NextResponse.json(
        { message: "Please sign in." },
        { status: 401 },
      ),
    };
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return { authorized: false, response: passwordChangeResponse };
  }

  if (!isAcademicStaff(session.user.role)) {
    return {
      authorized: false,
      response: NextResponse.json(
        { message: "You are not allowed to manage lesson plans." },
        { status: 403 },
      ),
    };
  }

  return { authorized: true, session };
}

/**
 * Instructors may only work on cohorts assigned to them. Administrators and
 * academic coordinators may review any cohort.
 */
export async function canManageLessonPlanCohort(
  session: Session,
  cohortId: string,
) {
  if (session.user.role !== UserRole.INSTRUCTOR) {
    return true;
  }

  const cohort = await prisma.cohort.findFirst({
    where: { id: cohortId, instructor: { userId: session.user.id } },
    select: { id: true },
  });

  return Boolean(cohort);
}

export async function uploadForSession(uploadId: string, session: Session) {
  const upload = await prisma.lessonPlanUpload.findUnique({
    where: { id: uploadId },
    include: {
      cohort: {
        select: {
          id: true,
          name: true,
          code: true,
          timeZone: true,
          instructorId: true,
        },
      },
      curriculum: { select: { id: true, name: true, code: true } },
      instructor: { select: { id: true, userId: true } },
      previousUpload: { select: { id: true, planId: true } },
    },
  });

  if (!upload) {
    return null;
  }

  if (session.user.role === UserRole.INSTRUCTOR) {
    const ownsUpload = upload.uploadedById === session.user.id;
    const ownsCohort = upload.cohortId
      ? await canManageLessonPlanCohort(session, upload.cohortId)
      : false;

    if (!ownsUpload && !ownsCohort) {
      return null;
    }
  }

  return upload;
}
