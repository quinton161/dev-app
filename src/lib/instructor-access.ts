import { UserRole } from "@/src/lib/enums";
import { db } from "./prisma";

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
  return db.orm.public.Instructor
    .select("id", "employeeCode")
    .where({ userId })
    .first();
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

  const cohort = await db.orm.public.Cohort
    .select("id")
    .where({ id: cohortId, instructorId: instructor.id })
    .first();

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

  const cohorts = await db.orm.public.Cohort
    .select("id")
    .where({ instructorId: instructor.id })
    .all();

  return cohorts.map((cohort) => cohort.id);
}
