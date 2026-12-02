import type { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";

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

/**
 * Assignments visible to the signed-in user.
 * Instructors see their own cohorts, students only published work for
 * cohorts they are actively enrolled in, academic staff see everything.
 */
export function visibleAssignmentWhere(
  role: UserRole,
  userId: string,
  hubId?: string | null,
): Prisma.AssignmentWhereInput {
  const hubFilter = hubId ? { hubId } : {};

  if (role === UserRole.INSTRUCTOR) {
    return { cohort: { ...hubFilter, instructor: { userId } } };
  }

  if (role === UserRole.STUDENT) {
    return {
      status: "PUBLISHED",
      cohort: {
        ...hubFilter,
        enrollments: { some: { status: "ACTIVE", student: { userId } } },
      },
    };
  }

  return hubId ? { cohort: hubFilter } : {};
}
