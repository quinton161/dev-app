import { z } from "zod";
import {
  lessonPlanDraftSchema,
  type ExtractedLesson,
  type LessonPlanDraft,
} from "./lesson-plan-extraction";
import { deriveLessonDates } from "./lesson-plan-dates";
import { parseTimeLabel, zonedTimeToUtc } from "./time-zone";

export const TEACHING_DAY_START_MINUTES = 8 * 60;
export const TEACHING_DAY_END_MINUTES = 17 * 60 + 30;

export type PlannedLesson = {
  date: string | null;
  dateSource: "document" | "derived" | "missing";
  dayLabel: string | null;
  weekNumber: number | null;
  startTime: string | null;
  endTime: string | null;
  startMinutes: number | null;
  endMinutes: number | null;
  title: string;
  topic: string | null;
  moduleNumber: number | null;
  objectives: string[];
  activities: string[];
  resources: string[];
  assignments: string[];
  assessments: string[];
  achievements: string[];
  isAssessment: boolean;
  sourceQuote: string;
};

export type ScheduleConflict = {
  severity: "error" | "warning";
  code: string;
  message: string;
  lessonIndexes: number[];
};

export type ExistingScheduledItem = {
  id: string;
  planId: string;
  planStatus: string;
  cohortId: string;
  instructorId: string | null;
  date: string;
  title: string;
  startMinutes: number | null;
  endMinutes: number | null;
  hasRecord?: boolean;
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeLabel = z.string().regex(/^\d{2}:\d{2}$/);

/** Shape of a lesson as edited and approved by the instructor. */
export const plannedLessonSchema = z.strictObject({
  date: isoDate.nullable(),
  dateSource: z.enum(["document", "derived", "missing"]),
  dayLabel: z.string().trim().max(40).nullable(),
  weekNumber: z.number().int().min(1).max(60).nullable().default(null),
  startTime: timeLabel.nullable(),
  endTime: timeLabel.nullable(),
  startMinutes: z.number().int().min(0).max(1439).nullable(),
  endMinutes: z.number().int().min(0).max(1439).nullable(),
  title: z.string().trim().min(1).max(200),
  topic: z.string().trim().max(300).nullable(),
  moduleNumber: z.number().int().min(1).max(1000).nullable(),
  objectives: z.array(z.string().trim().min(1).max(500)).max(30),
  activities: z.array(z.string().trim().min(1).max(500)).max(30),
  resources: z.array(z.string().trim().min(1).max(500)).max(30),
  assignments: z.array(z.string().trim().min(1).max(500)).max(20),
  assessments: z.array(z.string().trim().min(1).max(500)).max(20),
  achievements: z.array(z.string().trim().min(1).max(500)).max(20),
  isAssessment: z.boolean(),
  sourceQuote: z.string().trim().max(1000),
});

const conflictSchema = z.strictObject({
  severity: z.enum(["error", "warning"]),
  code: z.string().max(60),
  message: z.string().max(500),
  lessonIndexes: z.array(z.number().int().min(0)).max(50),
});

const matchSchema = z.strictObject({
  moduleId: z.string(),
  moduleNumber: z.number().int(),
  moduleTitle: z.string(),
  topicId: z.string().nullable(),
  topicNumber: z.number().int().nullable(),
  topicTitle: z.string().nullable(),
  score: z.number(),
});

const diffSchema = z.strictObject({
  added: z.number().int(),
  removed: z.number().int(),
  changed: z.number().int(),
  unchanged: z.number().int(),
  removedTitles: z.array(z.string()).max(300),
  changedTitles: z.array(z.string()).max(300),
});

export type StoredLessonPlanReview = {
  draft: LessonPlanDraft;
  lessons: PlannedLesson[];
  weekStart: string | null;
  timeZone: string | null;
  assumedWeekStart: boolean;
  assumedTimeZone: boolean;
  notes: string[];
  conflicts: ScheduleConflict[];
  matches: Array<CurriculumMatch | null>;
  diff: RevisionDiff | null;
  generatedAt: string;
};

const storedReviewSchema = z.strictObject({
  draft: lessonPlanDraftSchema,
  lessons: z.array(plannedLessonSchema).min(1).max(300),
  weekStart: isoDate.nullable(),
  timeZone: z.string().max(64).nullable(),
  assumedWeekStart: z.boolean(),
  assumedTimeZone: z.boolean(),
  notes: z.array(z.string()).max(20),
  conflicts: z.array(conflictSchema).max(500),
  matches: z.array(matchSchema.nullable()).max(300),
  diff: diffSchema.nullable(),
  generatedAt: z.string(),
});

export function parseStoredReview(value: unknown) {
  const parsed = storedReviewSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function minutesFromLabel(value: string | null) {
  return value ? parseTimeLabel(value) : null;
}

/**
 * Turns the extracted lessons into calendar proposals. Dates come from the
 * document, or from an explicit week start plus the written weekday; they are
 * never invented. Friday always becomes the weekly assessment.
 */
export function buildProposedLessons(
  draft: LessonPlanDraft,
  weekStart: string | null,
): PlannedLesson[] {
  // Multi-week plans list "WEEK 2 / DAY 6" headings without calendar dates.
  // Their position inside the stated week places them on consecutive days from
  // the confirmed Monday, which the instructor sees as a derived date.
  const dated = deriveLessonDates(
    draft.lessons.map((lesson) => ({
      ...lesson,
      dateSource: lesson.date ? ("document" as const) : ("missing" as const),
    })),
    weekStart,
  );

  return dated.map((lesson) => {
    const date = lesson.date;
    const dateSource: PlannedLesson["dateSource"] = lesson.dateSource;
    const isFriday = date
      ? new Date(`${date}T00:00:00.000Z`).getUTCDay() === 5
      : false;
    const startMinutes = minutesFromLabel(lesson.startTime);
    const endMinutes = minutesFromLabel(lesson.endTime);

    return {
      date,
      dateSource,
      dayLabel: lesson.dayLabel,
      weekNumber: lesson.weekNumber,
      startTime: lesson.startTime,
      endTime: lesson.endTime,
      startMinutes,
      endMinutes,
      title: lesson.title,
      topic: lesson.topic,
      moduleNumber: lesson.moduleNumber,
      objectives: lesson.objectives,
      activities: lesson.activities,
      resources: lesson.resources,
      assignments: lesson.assignments,
      assessments: lesson.assessments,
      achievements: lesson.achievements,
      isAssessment: lesson.isAssessment || isFriday,
      sourceQuote: lesson.sourceQuote,
    };
  });
}

export function earliestLessonDate(lessons: PlannedLesson[]) {
  const dates = lessons
    .map((lesson) => lesson.date)
    .filter((date): date is string => Boolean(date))
    .sort();

  return dates[0] ?? null;
}

function normalizeTitle(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function overlaps(
  aStart: number | null,
  aEnd: number | null,
  bStart: number | null,
  bEnd: number | null,
) {
  if (aStart === null || aEnd === null || bStart === null || bEnd === null) {
    return false;
  }

  return aStart < bEnd && bStart < aEnd;
}

/**
 * Scheduling checks for the proposed lessons, compared with lessons that are
 * already scheduled for the same cohort or instructor.
 */
export function detectScheduleConflicts({
  lessons,
  existing,
  cohortName,
}: {
  lessons: PlannedLesson[];
  existing: ExistingScheduledItem[];
  cohortName: string;
}): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const byDate = new Map<string, number[]>();

  lessons.forEach((lesson, index) => {
    if (!lesson.date) {
      conflicts.push({
        severity: "error",
        code: "MISSING_DATE",
        message: `“${lesson.title}” has no date. Add one before publishing.`,
        lessonIndexes: [index],
      });
      return;
    }

    const bucket = byDate.get(lesson.date) ?? [];
    bucket.push(index);
    byDate.set(lesson.date, bucket);

    if (lesson.startMinutes === null || lesson.endMinutes === null) {
      conflicts.push({
        severity: "warning",
        code: "MISSING_TIME",
        message: `“${lesson.title}” has no teaching time stated. Add one or publish it without a time.`,
        lessonIndexes: [index],
      });
    } else {
      if (lesson.endMinutes <= lesson.startMinutes) {
        conflicts.push({
          severity: "error",
          code: "INVALID_DURATION",
          message: `“${lesson.title}” ends before or when it starts.`,
          lessonIndexes: [index],
        });
      } else if (lesson.endMinutes - lesson.startMinutes > 6 * 60) {
        conflicts.push({
          severity: "warning",
          code: "LONG_LESSON",
          message: `“${lesson.title}” is longer than six hours.`,
          lessonIndexes: [index],
        });
      }

      if (
        lesson.startMinutes < TEACHING_DAY_START_MINUTES ||
        lesson.endMinutes > TEACHING_DAY_END_MINUTES
      ) {
        conflicts.push({
          severity: "warning",
          code: "OUTSIDE_TEACHING_HOURS",
          message: `“${lesson.title}” is outside the configured teaching hours (08:00–17:30).`,
          lessonIndexes: [index],
        });
      }
    }

    for (const other of existing) {
      if (other.date !== lesson.date) {
        continue;
      }

      if (normalizeTitle(other.title) === normalizeTitle(lesson.title)) {
        conflicts.push({
          severity: "warning",
          code: "DUPLICATE_EXISTING",
          message: `“${lesson.title}” already exists on ${lesson.date} in ${cohortName}. Publishing will update the existing lesson instead of adding another.`,
          lessonIndexes: [index],
        });
      }

      if (
        overlaps(
          lesson.startMinutes,
          lesson.endMinutes,
          other.startMinutes,
          other.endMinutes,
        )
      ) {
        conflicts.push({
          severity: "error",
          code: "COHORT_OVERLAP",
          message: `${cohortName} already has “${other.title}” at that time on ${lesson.date}.`,
          lessonIndexes: [index],
        });
      }
    }

    conflicts.push(
      ...instructorDoubleBookings(lesson, index, existing),
    );
  });

  for (const [date, indexes] of byDate) {
    for (let first = 0; first < indexes.length; first += 1) {
      for (let second = first + 1; second < indexes.length; second += 1) {
        const a = lessons[indexes[first]!]!;
        const b = lessons[indexes[second]!]!;

        if (normalizeTitle(a.title) === normalizeTitle(b.title)) {
          conflicts.push({
            severity: "warning",
            code: "DUPLICATE_IN_PLAN",
            message: `“${a.title}” appears twice on ${date}.`,
            lessonIndexes: [indexes[first]!, indexes[second]!],
          });
        } else if (
          overlaps(a.startMinutes, a.endMinutes, b.startMinutes, b.endMinutes)
        ) {
          conflicts.push({
            severity: "warning",
            code: "PLAN_OVERLAP",
            message: `Two lessons overlap on ${date}: “${a.title}” and “${b.title}”.`,
            lessonIndexes: [indexes[first]!, indexes[second]!],
          });
        }
      }
    }
  }

  return conflicts;
}

function instructorDoubleBookings(
  lesson: PlannedLesson,
  index: number,
  existing: ExistingScheduledItem[],
): ScheduleConflict[] {
  if (lesson.startMinutes === null || lesson.endMinutes === null) {
    return [];
  }

  return existing
    .filter(
      (item) =>
        item.planStatus === "APPROVED" &&
        overlaps(
          lesson.startMinutes,
          lesson.endMinutes,
          item.startMinutes,
          item.endMinutes,
        ),
    )
    .map((item) => ({
      severity: "error" as const,
      code: "INSTRUCTOR_DOUBLE_BOOKED",
      message: `You are already teaching “${item.title}” at that time on ${lesson.date}.`,
      lessonIndexes: [index],
    }));
}

export function hasBlockingConflicts(conflicts: ScheduleConflict[]) {
  return conflicts.some((conflict) => conflict.severity === "error");
}

export type CurriculumTopicOption = {
  moduleId: string;
  moduleNumber: number;
  moduleTitle: string;
  topicId: string;
  topicNumber: number;
  topicTitle: string;
};

export type CurriculumMatch = {
  moduleId: string;
  moduleNumber: number;
  moduleTitle: string;
  topicId: string | null;
  topicNumber: number | null;
  topicTitle: string | null;
  score: number;
};

function tokens(value: string) {
  return new Set(
    normalizeTitle(value)
      .split(" ")
      .filter((token) => token.length > 2),
  );
}

function similarity(left: string, right: string) {
  const leftTokens = tokens(left);
  const rightTokens = tokens(right);

  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return 0;
  }

  let shared = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      shared += 1;
    }
  }

  return shared / Math.max(leftTokens.size, rightTokens.size);
}

/**
 * Matches proposed lessons against the approved curriculum. Lessons that do
 * not match are reported instead of guessing, and the curriculum is untouched.
 */
export function matchLessonsToCurriculum(
  lessons: PlannedLesson[],
  topics: CurriculumTopicOption[],
) {
  const matches: Array<CurriculumMatch | null> = lessons.map((lesson) => {
    const haystack = [lesson.topic, lesson.title].filter(Boolean).join(" ");
    let best: { match: CurriculumMatch; score: number } | null = null;

    for (const topic of topics) {
      const score = similarity(haystack, topic.topicTitle);
      const moduleBonus =
        lesson.moduleNumber && lesson.moduleNumber === topic.moduleNumber
          ? 0.25
          : 0;
      const total = score + moduleBonus;

      if (total >= 0.5 && (!best || total > best.score)) {
        best = {
          match: {
            moduleId: topic.moduleId,
            moduleNumber: topic.moduleNumber,
            moduleTitle: topic.moduleTitle,
            topicId: topic.topicId,
            topicNumber: topic.topicNumber,
            topicTitle: topic.topicTitle,
            score: Math.min(1, Number(total.toFixed(2))),
          },
          score: total,
        };
      }
    }

    return best?.match ?? null;
  });

  return {
    matches,
    unmatchedLessonIndexes: matches
      .map((match, index) => (match ? null : index))
      .filter((index): index is number => index !== null),
  };
}

export type RevisionDiff = {
  added: number;
  removed: number;
  changed: number;
  unchanged: number;
  removedTitles: string[];
  changedTitles: string[];
};

/** Compares a revised plan with the lessons already published for the cohort. */
// A revision may retitle or move a session. Prefer the same date and title,
// then a single session on that date, so a rewritten plan updates in place
// instead of creating a duplicate beside the lesson it replaces.
export function matchExistingSchedule<T extends { title: string; date: string }>(
  lesson: PlannedLesson,
  items: T[],
): number {
  if (!lesson.date) {
    return -1;
  }

  const candidates = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.date === lesson.date);

  if (candidates.length === 0) {
    return -1;
  }

  const exact = candidates.find(
    ({ item }) => normalizeTitle(item.title) === normalizeTitle(lesson.title),
  );

  if (exact) {
    return exact.index;
  }

  return candidates.length === 1 ? candidates[0]!.index : -1;
}

export function diffAgainstExisting(
  lessons: PlannedLesson[],
  existing: ExistingScheduledItem[],
): RevisionDiff {
  const remaining = [...existing];
  const diff: RevisionDiff = {
    added: 0,
    removed: 0,
    changed: 0,
    unchanged: 0,
    removedTitles: [],
    changedTitles: [],
  };

  for (const lesson of lessons) {
    if (!lesson.date) {
      continue;
    }

    const index = matchExistingSchedule(lesson, remaining);

    if (index === -1) {
      diff.added += 1;
      continue;
    }

    const [match] = remaining.splice(index, 1);
    const changed =
      normalizeTitle(match!.title) !== normalizeTitle(lesson.title) ||
      match!.startMinutes !== lesson.startMinutes ||
      match!.endMinutes !== lesson.endMinutes;

    if (changed) {
      diff.changed += 1;
      diff.changedTitles.push(lesson.title);
    } else {
      diff.unchanged += 1;
    }
  }

  diff.removed = remaining.length;
  diff.removedTitles = remaining.map((item) => item.title);

  return diff;
}

export function planItemTimestamps(
  lesson: PlannedLesson,
  timeZone: string,
) {
  if (!lesson.date) {
    return { startsAtUtc: null, endsAtUtc: null };
  }

  return {
    startsAtUtc:
      lesson.startMinutes === null
        ? null
        : zonedTimeToUtc(lesson.date, lesson.startMinutes, timeZone),
    endsAtUtc:
      lesson.endMinutes === null
        ? null
        : zonedTimeToUtc(lesson.date, lesson.endMinutes, timeZone),
  };
}

export function isPlannedLesson(value: unknown): value is PlannedLesson {
  if (!value || typeof value !== "object") {
    return false;
  }

  const lesson = value as Partial<PlannedLesson>;

  return (
    typeof lesson.title === "string" &&
    typeof lesson.isAssessment === "boolean" &&
    Array.isArray(lesson.objectives) &&
    Array.isArray(lesson.activities)
  );
}

export function weekdayName(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    timeZone: "UTC",
  });
}

export function formatLessonTime(lesson: PlannedLesson) {
  if (lesson.startMinutes === null) {
    return "Time not stated";
  }

  const label = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
      minutes % 60,
    ).padStart(2, "0")}`;

  return lesson.endMinutes === null
    ? label(lesson.startMinutes)
    : `${label(lesson.startMinutes)} – ${label(lesson.endMinutes)}`;
}

export function sortLessons(lessons: PlannedLesson[]) {
  return [...lessons].sort((left, right) => {
    const dateCompare = (left.date ?? "9999-12-31").localeCompare(
      right.date ?? "9999-12-31",
    );

    if (dateCompare !== 0) {
      return dateCompare;
    }

    return (left.startMinutes ?? 0) - (right.startMinutes ?? 0);
  });
}

export function extractedLessonToPlanned(
  lesson: ExtractedLesson,
  weekStart: string | null,
): PlannedLesson {
  return buildProposedLessons(
    {
      courseName: null,
      cohortCode: null,
      weekStart,
      timeZone: null,
      lessons: [lesson],
      notes: [],
    },
    weekStart,
  )[0]!;
}
