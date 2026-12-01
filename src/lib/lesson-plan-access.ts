import { NextResponse } from "next/server";
import { auth } from "../../auth";
import type { Session } from "next-auth";
import { and } from "@prisma/orm-postgres/orm-client";
import { UserRole } from "@/src/lib/enums";
import { rejectPendingPasswordChange } from "./password-policy";
import { isAcademicStaff } from "./instructor-access";
import { db } from "./prisma";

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

  const cohort = await db.orm.public.Cohort
    .select("id")
    .where((c) =>
      and(c.id.eq(cohortId), c.instructor.some((i) => i.userId.eq(session.user.id))),
    )
    .first();

  return Boolean(cohort);
}

export async function uploadForSession(uploadId: string, session: Session) {
  const upload = await db.orm.public.LessonPlanUpload
    .include("cohort", (cohort) =>
      cohort.select("id", "name", "code", "timeZone", "instructorId"),
    )
    .include("curriculum", (curriculum) =>
      curriculum.select("id", "name", "code"),
    )
    .include("instructor", (instructor) => instructor.select("id", "userId"))
    .include("previousUpload", (previousUpload) =>
      previousUpload.select("id", "planId"),
    )
    .first({ id: uploadId });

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
