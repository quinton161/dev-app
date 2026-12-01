import type { Condition, ModelAccessor } from "@prisma/orm-postgres/orm-client";
import { and } from "@prisma/orm-postgres/orm-client";
import type { Contract } from "@/src/prisma/contract";
import { UserRole } from "@/src/lib/enums";

/** Roles that may create, publish and manage assessments. */
export const assignmentManagerRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
];

/** Roles that may approve generated schedules and curriculum changes. */
export const academicApproverRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
];

/** Roles that see institution-wide academic data. */
export const institutionReportingRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
];

export function canManageAssignments(role: UserRole) {
  return assignmentManagerRoles.includes(role);
}

type AssignmentAccessor = ModelAccessor<Contract, "Assignment", "public">;

/**
 * Assignments visible to the signed-in user.
 * Instructors see their own cohorts, students only published work for
 * cohorts they are actively enrolled in, academic staff see everything.
 */
export function visibleAssignmentWhere(
  role: UserRole,
  userId: string,
): (row: AssignmentAccessor) => Condition {
  if (role === UserRole.INSTRUCTOR) {
    return (assignment) =>
      assignment.cohort.some((c) =>
        c.instructor.some((i) => i.userId.eq(userId)),
      );
  }

  if (role === UserRole.STUDENT) {
    return (assignment) =>
      and(
        assignment.status.eq("PUBLISHED"),
        assignment.cohort.some((c) =>
          c.enrollments.some((e) =>
            and(
              e.status.eq("ACTIVE"),
              e.student.some((s) => s.userId.eq(userId)),
            ),
          ),
        ),
      );
  }

  return (assignment) => assignment.id.isNotNull();
}
