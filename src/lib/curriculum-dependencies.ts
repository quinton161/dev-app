import { and } from "@prisma/orm-postgres/orm-client";
import { db } from "./prisma";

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

async function count(query: Promise<{ total: number }>) {
  return (await query).total;
}

/**
 * Deleting curriculum content never silently removes academic history. This
 * reports what still points at a record so the caller can archive instead.
 */
export async function moduleDependencies(moduleId: string): Promise<DependencyReport> {
  const [lessons, assignments, plans, moduleRecord] = await Promise.all([
    count(
      db.orm.public.TeachingPlanItem
        .where((item) => item.moduleId.eq(moduleId))
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.Assignment
        .where((a) => a.moduleId.eq(moduleId))
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.TeachingPlanItem
        .where((item) =>
          and(
            item.moduleId.eq(moduleId),
            item.plan.some((plan) => plan.status.eq("APPROVED")),
          ),
        )
        .aggregate((a) => ({ total: a.count() })),
    ),
    db.orm.public.CurriculumModule
      .select("curriculumId")
      .first({ id: moduleId }),
  ]);

  const counts: DependencyCounts = {
    lessons,
    assignments,
    plans,
    students: moduleRecord
      ? await count(
          db.orm.public.Student
            .where((s) => s.specialisationId.eq(moduleRecord.curriculumId))
            .aggregate((a) => ({ total: a.count() })),
        )
      : 0,
    documents: 0,
  };

  const blockers = describe(counts);
  return { counts, blockers, hasDependencies: blockers.length > 0 };
}

export async function topicDependencies(topicId: string): Promise<DependencyReport> {
  const [lessons, assignments] = await Promise.all([
    count(
      db.orm.public.TeachingPlanItem
        .where((item) => item.topicId.eq(topicId))
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.Assignment
        .where((a) => a.topicId.eq(topicId))
        .aggregate((a) => ({ total: a.count() })),
    ),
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
    count(
      db.orm.public.TeachingPlanItem
        .where((item) =>
          item.plan.some((plan) => plan.curriculumId.eq(curriculumId)),
        )
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.Assignment
        .where((a) => a.curriculumId.eq(curriculumId))
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.Student
        .where((s) => s.specialisationId.eq(curriculumId))
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.TeachingPlan
        .where((plan) => plan.curriculumId.eq(curriculumId))
        .aggregate((a) => ({ total: a.count() })),
    ),
    count(
      db.orm.public.CurriculumDocument
        .where((document) => document.curriculumId.eq(curriculumId))
        .aggregate((a) => ({ total: a.count() })),
    ),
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
