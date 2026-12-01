import type { Condition, ModelAccessor } from "@prisma/orm-postgres/orm-client";
import type { Contract } from "@/src/prisma/contract";
import type { Session } from "next-auth";
import { UserRole } from "@/src/lib/enums";

export const cohortManagerRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
];

export function canManageCohorts(role: UserRole) {
  return cohortManagerRoles.includes(role);
}

type CohortAccessor = ModelAccessor<Contract, "Cohort", "public">;

/**
 * The cohorts the signed-in user may see: an instructor their own cohorts,
 * a student the cohorts they are enrolled in, academic staff everything.
 */
export function visibleCohortWhere(session: Session): (row: CohortAccessor) => Condition {
  if (
    session.user.role === UserRole.INSTRUCTOR &&
    session.user.id
  ) {
    const userId = session.user.id;
    return (cohort) => cohort.instructor.some((i) => i.userId.eq(userId));
  }

  if (session.user.role === UserRole.STUDENT && session.user.id) {
    const userId = session.user.id;
    return (cohort) =>
      cohort.enrollments.some((e) => e.student.some((s) => s.userId.eq(userId)));
  }

  return (cohort) => cohort.id.isNotNull();
}
