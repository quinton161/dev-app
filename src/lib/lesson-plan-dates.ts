/**
 * Client-safe date derivation for proposed lessons. A lesson keeps the date the
 * document states. When it does not state one, an explicit WEEK / DAY heading
 * plus the confirmed Monday decides the day; nothing is guessed from nothing.
 */

export type DateDerivableLesson = {
  date: string | null;
  dateSource: "document" | "derived" | "missing";
  dayLabel: string | null;
  weekNumber: number | null;
};

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export function weekdayIndexFromLabel(label: string | null) {
  if (!label) {
    return null;
  }

  const normalized = label.trim().toLowerCase();
  if (normalized.length < 3) {
    return null;
  }

  const index = WEEKDAY_NAMES.findIndex(
    (name) => name === normalized || name.startsWith(normalized.slice(0, 3)),
  );

  return index >= 0 ? index : null;
}

export function addDaysToIsoDate(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function isMonday(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`).getUTCDay() === 1;
}

/**
 * Recomputes every date that came from the plan's own structure. Dates copied
 * from the document are never moved, so changing the week start only shifts the
 * lessons that were derived from it.
 */
export function deriveLessonDates<T extends DateDerivableLesson>(
  lessons: T[],
  weekStart: string | null,
): T[] {
  const usableWeekStart = weekStart && isMonday(weekStart) ? weekStart : null;
  const weekPositions = new Map<number, number>();

  return lessons.map((lesson) => {
    if (lesson.dateSource === "document" && lesson.date) {
      return lesson;
    }

    if (!usableWeekStart) {
      return { ...lesson, date: null, dateSource: "missing" as const };
    }

    let date: string | null = null;

    if (lesson.weekNumber !== null) {
      const position = weekPositions.get(lesson.weekNumber) ?? 0;
      weekPositions.set(lesson.weekNumber, position + 1);
      date = addDaysToIsoDate(
        usableWeekStart,
        (lesson.weekNumber - 1) * 7 + Math.min(position, 6),
      );
    } else {
      const weekday = weekdayIndexFromLabel(lesson.dayLabel);
      if (weekday !== null) {
        date = addDaysToIsoDate(usableWeekStart, (weekday + 6) % 7);
      }
    }

    return {
      ...lesson,
      date,
      dateSource: date ? ("derived" as const) : ("missing" as const),
    };
  });
}
