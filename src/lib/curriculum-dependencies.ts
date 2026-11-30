import { prisma } from "./prisma";

export type DependencyCounts = {
  lessons: number;
  assignments: number;
  students: number;
  plans: number;
  documents: number;
};

export type DependencyReport = {
  counts: DependencyCounts;
  hasDependencies: boolean;
  blockers: string[];
};

function describe(counts: DependencyCounts): string[] {
  const blockers: string[] = [];
  if (counts.lessons > 0) {
    blockers.push(`${counts.lessons} scheduled lesson${counts.lessons === 1 ? "" : "s"}`);
  }
  if (counts.assignments > 0) {
    blockers.push(`${counts.assignments} assignment${counts.assignments === 1 ? "" : "s"}`);
  }
  if (counts.students > 0) {
    blockers.push(`${counts.students} enrolled student${counts.students === 1 ? "" : "s"}`);
  }
  if (counts.plans > 0) {
    blockers.push(`${counts.plans} teaching plan${counts.plans === 1 ? "" : "s"}`);
  }
  if (counts.documents > 0) {
    blockers.push(`${counts.documents} source document${counts.documents === 1 ? "" : "s"}`);
  }
  return blockers;
}

/**
 * Deleting curriculum content never silently removes academic history. This
 * reports what still points at a record so the caller can archive instead.
 */
export async function moduleDependencies(moduleId: string): Promise<DependencyReport> {
  const [lessons, assignments, plans, moduleRecord] = await Promise.all([
    prisma.teachingPlanItem.count({ where: { moduleId } }),
    prisma.assignment.count({ where: { moduleId } }),
    prisma.teachingPlanItem.count({
      where: { moduleId, plan: { status: "APPROVED" } },
    }),
    prisma.curriculumModule.findUnique({
      where: { id: moduleId },
      select: { curriculumId: true },
    }),
  ]);

  const counts: DependencyCounts = {
    lessons,
    assignments,
    plans,
    students: moduleRecord
      ? await prisma.student.count({
          where: { specialisationId: moduleRecord.curriculumId },
        })
      : 0,
    documents: 0,
  };

  const blockers = describe(counts);
  return { counts, blockers, hasDependencies: blockers.length > 0 };
}

export async function topicDependencies(topicId: string): Promise<DependencyReport> {
  const [lessons, assignments] = await Promise.all([
    prisma.teachingPlanItem.count({ where: { topicId } }),
    prisma.assignment.count({ where: { topicId } }),
  ]);

  const counts: DependencyCounts = {
    lessons,
    assignments,
    students: 0,
    plans: 0,
    documents: 0,
  };

  const blockers = describe(counts);
  return { counts, blockers, hasDependencies: blockers.length > 0 };
}

export async function curriculumDependencies(
  curriculumId: string,
): Promise<DependencyReport> {
  const [lessons, assignments, students, plans, documents] = await Promise.all([
    prisma.teachingPlanItem.count({
      where: { plan: { curriculumId } },
    }),
    prisma.assignment.count({ where: { curriculumId } }),
    prisma.student.count({ where: { specialisationId: curriculumId } }),
    prisma.teachingPlan.count({ where: { curriculumId } }),
    prisma.curriculumDocument.count({ where: { curriculumId } }),
  ]);

  const counts: DependencyCounts = {
    lessons,
    assignments,
    students,
    plans,
    documents,
  };

  const blockers = describe(counts);
  return { counts, blockers, hasDependencies: blockers.length > 0 };
}
