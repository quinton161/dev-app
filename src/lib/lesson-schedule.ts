import { formatInstantRange, minutesToLabel, zonedTimeToUtc } from "./time-zone";

/**
 * Every lesson reaches the calendar with a time, even when the planner or the
 * uploaded document did not state one. The teaching day starts at 09:30,
 * Monday to Thursday run a full teaching block; Friday is the weekly assessment
 * and finishes earlier. Instructors can still set an exact time when they
 * publish a plan.
 */
export const DEFAULT_LESSON_START_MINUTES = 9 * 60 + 30;
export const DEFAULT_LESSON_END_MINUTES = 13 * 60 + 30;
export const DEFAULT_ASSESSMENT_END_MINUTES = 11 * 60 + 30;

/** Check-in opens shortly before the lesson and turns late after the grace time. */
export const CHECK_IN_OPENS_MINUTES_BEFORE = 15;
export const CHECK_IN_ON_TIME_GRACE_MINUTES = 15;

export function isAssessmentDay(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`).getUTCDay() === 5;
}

export function defaultLessonWindow(isoDate: string, isAssessment: boolean) {
  return {
    startMinutes: DEFAULT_LESSON_START_MINUTES,
    endMinutes:
      isAssessment || isAssessmentDay(isoDate)
        ? DEFAULT_ASSESSMENT_END_MINUTES
        : DEFAULT_LESSON_END_MINUTES,
  };
}

/** Default wall-clock window converted to the stored UTC instants. */
export function defaultLessonTimestamps(
  isoDate: string,
  isAssessment: boolean,
  timeZone: string,
) {
  const window = defaultLessonWindow(isoDate, isAssessment);

  return {
    ...window,
    startsAtUtc: zonedTimeToUtc(isoDate, window.startMinutes, timeZone),
    endsAtUtc: zonedTimeToUtc(isoDate, window.endMinutes, timeZone),
  };
}

type TimeableLesson = {
  date: Date;
  isAssessment: boolean;
  startMinutes: number | null;
  endMinutes: number | null;
  startsAtUtc: Date | null;
  endsAtUtc: Date | null;
};

/**
 * The one time label every view uses for a lesson. Falls back to the default
 * teaching block for older lessons stored without a time.
 */
export function lessonTimeRange(lesson: TimeableLesson, timeZone: string) {
  const actual = formatInstantRange(
    lesson.startsAtUtc,
    lesson.endsAtUtc,
    timeZone,
  );

  if (actual) {
    return actual;
  }

  if (lesson.startMinutes !== null) {
    return lesson.endMinutes === null
      ? minutesToLabel(lesson.startMinutes)
      : `${minutesToLabel(lesson.startMinutes)} – ${minutesToLabel(lesson.endMinutes)}`;
  }

  const isoDate = lesson.date.toISOString().slice(0, 10);
  const fallback = defaultLessonWindow(isoDate, lesson.isAssessment);

  return `${minutesToLabel(fallback.startMinutes)} – ${minutesToLabel(fallback.endMinutes)}`;
}

export type CheckInWindow = {
  opensAt: Date;
  onTimeUntil: Date;
  closesAt: Date;
};

/**
 * The window a student may mark themselves present in. It is anchored to the
 * lesson's real start and end, so it works for lessons that were stored
 * without a time by falling back to the 09:30 teaching block.
 */
export function lessonCheckInWindow(
  lesson: TimeableLesson,
  timeZone: string,
): CheckInWindow | null {
  const isoDate = lesson.date.toISOString().slice(0, 10);
  const fallback = defaultLessonWindow(isoDate, lesson.isAssessment);
  const startMinutes = lesson.startMinutes ?? fallback.startMinutes;
  const endMinutes = lesson.endMinutes ?? fallback.endMinutes;
  const startsAt =
    lesson.startsAtUtc ?? zonedTimeToUtc(isoDate, startMinutes, timeZone);
  const endsAt = lesson.endsAtUtc ?? zonedTimeToUtc(isoDate, endMinutes, timeZone);

  if (!startsAt || !endsAt) {
    return null;
  }

  return {
    opensAt: new Date(
      startsAt.getTime() - CHECK_IN_OPENS_MINUTES_BEFORE * 60_000,
    ),
    onTimeUntil: new Date(
      startsAt.getTime() + CHECK_IN_ON_TIME_GRACE_MINUTES * 60_000,
    ),
    closesAt: endsAt,
  };
}

export type CheckInPhase = "NOT_OPEN" | "ON_TIME" | "LATE" | "CLOSED";

export function checkInPhaseAt(now: Date, window: CheckInWindow): CheckInPhase {
  if (now.getTime() < window.opensAt.getTime()) {
    return "NOT_OPEN";
  }
  if (now.getTime() > window.closesAt.getTime()) {
    return "CLOSED";
  }
  return now.getTime() <= window.onTimeUntil.getTime() ? "ON_TIME" : "LATE";
}

type ScheduledPlan = {
  id: string;
  approvedAt: Date | null;
  cohort: { id: string };
};

/**
 * A cohort must never be taught two different lessons for the same day just
 * because two plans were approved for the same week. When approved plans
 * overlap, the most recently approved one wins and older duplicates are
 * hidden from every calendar that uses this helper.
 */
export function dedupeOverlappingPlans<
  T extends { planId: string; date: Date; plan: ScheduledPlan },
>(items: T[]) {
  const plansByDay = new Map<string, Map<string, ScheduledPlan>>();

  for (const item of items) {
    const key = `${item.plan.cohort.id}:${item.date.toISOString().slice(0, 10)}`;
    const plans = plansByDay.get(key) ?? new Map<string, ScheduledPlan>();
    plans.set(item.plan.id, item.plan);
    plansByDay.set(key, plans);
  }

  const winners = new Map<string, string>();

  for (const [key, plans] of plansByDay) {
    const [winner] = [...plans.values()].sort((left, right) => {
      const leftApproved = left.approvedAt?.getTime() ?? 0;
      const rightApproved = right.approvedAt?.getTime() ?? 0;

      if (leftApproved !== rightApproved) {
        return rightApproved - leftApproved;
      }

      return right.id.localeCompare(left.id);
    });

    if (winner) {
      winners.set(key, winner.id);
    }
  }

  return items.filter(
    (item) =>
      winners.get(
        `${item.plan.cohort.id}:${item.date.toISOString().slice(0, 10)}`,
      ) === item.plan.id,
  );
}
