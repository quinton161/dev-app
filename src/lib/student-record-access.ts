import type { Condition, ModelAccessor } from "@prisma/orm-postgres/orm-client";
import { and, or } from "@prisma/orm-postgres/orm-client";
import type { Contract } from "@/src/prisma/contract";
import { UserRole } from "@/src/lib/enums";
import { db } from "./prisma";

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

type StudentAccessor = ModelAccessor<Contract, "Student", "public">;
type ProjectAssessmentAccessor = ModelAccessor<Contract, "ProjectAssessment", "public">;

/**
 * Students an instructor is responsible for: those enrolled in a cohort they
 * teach, plus students not yet placed in any cohort. Unassigned students have
 * no teacher to hide their work from, so leaving them out would strand their
 * submissions and GitHub projects.
 */
export function instructorStudentWhere(
  userId: string,
): (row: StudentAccessor) => Condition {
  return (student) =>
    or(
      student.enrollments.some((e) =>
        e.cohort.some((c) => c.instructor.some((i) => i.userId.eq(userId))),
      ),
      student.enrollments.none(),
    );
}

/** The same rule, expressed for GitHub project submissions. */
export function instructorProjectAssessmentWhere(
  userId: string,
): (row: ProjectAssessmentAccessor) => Condition {
  return (assessment) =>
    or(
      assessment.cohort.some((c) =>
        c.instructor.some((i) => i.userId.eq(userId)),
      ),
      assessment.student.some((s) =>
        s.enrollments.some((e) =>
          e.cohort.some((c) => c.instructor.some((i) => i.userId.eq(userId))),
        ),
      ),
      assessment.student.some((s) => s.enrollments.none()),
    );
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
export async function canAccessStudentRecord(actor: RecordActor, studentId: string) {
  if (actor.role === UserRole.STUDENT) {
    const own = await db.orm.public.Student
      .select("id")
      .where((s) => and(s.id.eq(studentId), s.userId.eq(actor.id)))
      .first();
    return Boolean(own);
  }

  if (hasAcademicWideStudentAccess(actor.role)) {
    return true;
  }

  if (actor.role !== UserRole.INSTRUCTOR) {
    return false;
  }

  const visible = await db.orm.public.Student
    .select("id")
    .where((s) => and(s.id.eq(studentId), instructorStudentWhere(actor.id)(s)))
    .first();

  return Boolean(visible);
}
