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
  hubId?: string | null,
) {
  if (role !== UserRole.INSTRUCTOR) {
    if (
      role !== UserRole.SUPER_ADMIN &&
      role !== UserRole.ADMIN &&
      role !== UserRole.ACADEMIC_COORDINATOR
    ) {
      return false;
    }

    if (!hubId) {
      return true;
    }

    const cohort = await prisma.cohort.findFirst({
      where: { id: cohortId, hubId },
      select: { id: true },
    });
    return Boolean(cohort);
  }

  const instructor = await instructorProfileFor(userId);
  if (!instructor) {
    return false;
  }

  const cohort = await prisma.cohort.findFirst({
    where: {
      id: cohortId,
      instructorId: instructor.id,
      ...(hubId ? { hubId } : {}),
    },
    select: { id: true },
  });

  return Boolean(cohort);
}

/** Cohort ids an instructor teaches, or null for academic-wide access. */
export async function scopedCohortIds(
  role: UserRole,
  userId: string,
  hubId?: string | null,
): Promise<string[] | null> {
  if (role !== UserRole.INSTRUCTOR && !hubId) {
    return null;
  }

  const instructor =
    role === UserRole.INSTRUCTOR ? await instructorProfileFor(userId) : null;
  if (role === UserRole.INSTRUCTOR && !instructor) return [];

  const cohorts = await prisma.cohort.findMany({
    where: {
      ...(instructor ? { instructorId: instructor.id } : {}),
      ...(hubId ? { hubId } : {}),
    },
    select: { id: true },
  });

  return cohorts.map((cohort) => cohort.id);
}
