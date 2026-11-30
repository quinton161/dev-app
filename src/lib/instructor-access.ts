import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "./prisma";

/** Roles allowed to record teaching activity and mark work. */
export const teachingRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
];

export function isAcademicStaff(role: UserRole) {
  return teachingRoles.includes(role);
}

export async function instructorProfileFor(userId: string) {
  return prisma.instructor.findUnique({
    where: { userId },
    select: { id: true, employeeCode: true },
  });
}

/**
 * Instructors may only act on cohorts assigned to them; academic
 * administrators and coordinators may act on any cohort.
 */
export async function canActOnCohort(
  role: UserRole,
  userId: string,
  cohortId: string,
) {
  if (role !== UserRole.INSTRUCTOR) {
    return role === UserRole.SUPER_ADMIN ||
      role === UserRole.ADMIN ||
      role === UserRole.ACADEMIC_COORDINATOR;
  }

  const instructor = await instructorProfileFor(userId);
  if (!instructor) {
    return false;
  }

  const cohort = await prisma.cohort.findFirst({
    where: { id: cohortId, instructorId: instructor.id },
    select: { id: true },
  });

  return Boolean(cohort);
}

/** Cohort ids an instructor teaches, or null for academic-wide access. */
export async function scopedCohortIds(
  role: UserRole,
  userId: string,
): Promise<string[] | null> {
  if (role !== UserRole.INSTRUCTOR) {
    return null;
  }

  const instructor = await instructorProfileFor(userId);
  if (!instructor) {
    return [];
  }

  const cohorts = await prisma.cohort.findMany({
    where: { instructorId: instructor.id },
    select: { id: true },
  });

  return cohorts.map((cohort) => cohort.id);
}
