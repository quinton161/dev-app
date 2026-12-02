import { UserRole } from "@/src/generated/prisma/enums";
import type { Prisma } from "@/src/generated/prisma/client";
import { prisma } from "./prisma";

export type RecordActor = { id: string; role: UserRole };

/**
 * One academic record is shared by every instructor who teaches the student.
 * Normal instructors see only students enrolled in their own cohorts;
 * academic coordinators and administrators see everything.
 */
export function hasAcademicWideStudentAccess(role: UserRole) {
  return (
    role === UserRole.SUPER_ADMIN ||
    role === UserRole.ADMIN ||
    role === UserRole.ACADEMIC_COORDINATOR
  );
}

/**
 * Students an instructor is responsible for: those enrolled in a cohort they
 * teach, plus students not yet placed in any cohort. Unassigned students have
 * no teacher to hide their work from, so leaving them out would strand their
 * submissions and GitHub projects.
 */
export function instructorStudentWhere(
  userId: string,
  hubId?: string | null,
): Prisma.StudentWhereInput {
  return {
    OR: [
      {
        enrollments: {
          some: {
            cohort: {
              ...(hubId ? { hubId } : {}),
              instructor: { userId },
            },
          },
        },
      },
      {
        enrollments: { none: {} },
        ...(hubId ? { user: { hubId } } : {}),
      },
    ],
  };
}

/** The same rule, expressed for GitHub project submissions. */
export function instructorProjectAssessmentWhere(
  userId: string,
  hubId?: string | null,
): Prisma.ProjectAssessmentWhereInput {
  return {
    OR: [
      {
        cohort: {
          ...(hubId ? { hubId } : {}),
          instructor: { userId },
        },
      },
      {
        student: {
          enrollments: {
            some: {
              cohort: {
                ...(hubId ? { hubId } : {}),
                instructor: { userId },
              },
            },
          },
        },
      },
      {
        student: {
          enrollments: { none: {} },
          ...(hubId ? { user: { hubId } } : {}),
        },
      },
    ],
  };
}

export function canWriteStudentRecord(role: UserRole) {
  return (
    role === UserRole.SUPER_ADMIN ||
    role === UserRole.ADMIN ||
    role === UserRole.ACADEMIC_COORDINATOR ||
    role === UserRole.INSTRUCTOR
  );
}

/**
 * Resolves whether an actor may open a student's academic folder. A student
 * always sees only their own record; an instructor only sees students enrolled
 * in a cohort they teach.
 */
export async function canAccessStudentRecord(
  actor: RecordActor,
  studentId: string,
  hubId?: string | null,
) {
  if (actor.role === UserRole.STUDENT) {
    const own = await prisma.student.findFirst({
      where: {
        id: studentId,
        userId: actor.id,
        ...(hubId ? { user: { hubId } } : {}),
      },
      select: { id: true },
    });
    return Boolean(own);
  }

  if (hasAcademicWideStudentAccess(actor.role)) {
    const visible = await prisma.student.findFirst({
      where: { id: studentId, ...(hubId ? { user: { hubId } } : {}) },
      select: { id: true },
    });
    return Boolean(visible);
  }

  if (actor.role !== UserRole.INSTRUCTOR) {
    return false;
  }

  const visible = await prisma.student.findFirst({
    where: {
      id: studentId,
      ...instructorStudentWhere(actor.id, hubId),
    },
    select: { id: true },
  });

  return Boolean(visible);
}
