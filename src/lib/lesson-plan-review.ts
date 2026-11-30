import { prisma } from "./prisma";
import {
  diffAgainstExisting,
  detectScheduleConflicts,
  earliestLessonDate,
  matchLessonsToCurriculum,
  type CurriculumMatch,
  type ExistingScheduledItem,
  type PlannedLesson,
  type RevisionDiff,
  type ScheduleConflict,
  type StoredLessonPlanReview,
} from "./lesson-plan-draft";
import type { LessonPlanDraft } from "./lesson-plan-extraction";
import { scheduledItemsForPlanning } from "./lesson-plan-schedule";
import { addDaysToIso } from "./lesson-plan-extraction";

/**
 * Builds the review payload shown to the instructor: curriculum matches,
 * scheduling conflicts and a revision diff against the published plan.
 */
export async function assembleReview({
  cohort,
  curriculumId,
  instructorId,
  previousPlanId,
  lessons,
  draft,
  weekStart,
  timeZone,
  assumedWeekStart,
  assumedTimeZone,
  notes,
}: {
  cohort: { id: string; name: string };
  curriculumId: string | null;
  instructorId: string | null;
  previousPlanId: string | null;
  lessons: PlannedLesson[];
  draft: LessonPlanDraft;
  weekStart: string | null;
  timeZone: string;
  assumedWeekStart: boolean;
  assumedTimeZone: boolean;
  notes: string[];
}): Promise<StoredLessonPlanReview> {
  const topics = curriculumId
    ? await prisma.curriculumModule.findMany({
        where: { curriculumId },
        orderBy: { number: "asc" },
        select: {
          id: true,
          number: true,
          title: true,
          topics: {
            orderBy: { number: "asc" },
            select: { id: true, number: true, title: true },
          },
        },
      })
    : [];

  const topicOptions = topics.flatMap((module) =>
    module.topics.map((topic) => ({
      moduleId: module.id,
      moduleNumber: module.number,
      moduleTitle: module.title,
      topicId: topic.id,
      topicNumber: topic.number,
      topicTitle: topic.title,
    })),
  );

  const { matches, unmatchedLessonIndexes } = matchLessonsToCurriculum(
    lessons,
    topicOptions,
  );

  const dates = lessons
    .map((lesson) => lesson.date)
    .filter((date): date is string => Boolean(date))
    .sort();
  const from = dates[0] ? addDaysToIso(dates[0], -7) : (weekStart ?? "2000-01-01");
  const to = dates[dates.length - 1]
    ? addDaysToIso(dates[dates.length - 1]!, 7)
    : (weekStart ?? "2100-12-31");

  const existing = await scheduledItemsForPlanning({
    cohortId: cohort.id,
    instructorId,
    excludePlanId: previousPlanId,
    from,
    to,
  });

  const conflicts: ScheduleConflict[] = detectScheduleConflicts({
    lessons,
    existing: existing.filter((item) => item.cohortId === cohort.id),
    cohortName: cohort.name,
  });

  for (const index of unmatchedLessonIndexes) {
    conflicts.push({
      severity: "warning",
      code: "CURRICULUM_UNMATCHED",
      message: `“${lessons[index]!.title}” could not be matched to an approved curriculum topic. The curriculum has not been changed.`,
      lessonIndexes: [index],
    });
  }

  let diff: RevisionDiff | null = null;

  if (previousPlanId) {
    const previousItems = await prisma.teachingPlanItem.findMany({
      where: { planId: previousPlanId },
      select: {
        id: true,
        title: true,
        date: true,
        startMinutes: true,
        endMinutes: true,
        plan: { select: { cohortId: true, instructorId: true, status: true, id: true } },
        record: { select: { id: true } },
      },
    });

    const mapped: ExistingScheduledItem[] = previousItems.map((item) => ({
      id: item.id,
      planId: item.plan.id,
      planStatus: item.plan.status,
      cohortId: item.plan.cohortId,
      instructorId: item.plan.instructorId,
      date: item.date.toISOString().slice(0, 10),
      title: item.title,
      startMinutes: item.startMinutes,
      endMinutes: item.endMinutes,
      hasRecord: Boolean(item.record),
    }));

    diff = diffAgainstExisting(lessons, mapped);
  }

  return {
    draft,
    lessons,
    weekStart,
    timeZone,
    assumedWeekStart,
    assumedTimeZone,
    notes,
    conflicts,
    matches: matches as Array<CurriculumMatch | null>,
    diff,
    generatedAt: new Date().toISOString(),
  };
}

export function reviewWeekStart(lessons: PlannedLesson[], fallback: string | null) {
  const earliest = earliestLessonDate(lessons) ?? fallback;

  if (!earliest) {
    return null;
  }

  const date = new Date(`${earliest}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
