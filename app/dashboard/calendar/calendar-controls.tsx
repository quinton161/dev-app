"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/src/components/uhms/cn";
import { buttonClass, inputClass } from "@/src/components/uhms/primitives";

export type CalendarView = "day" | "week" | "month";

export default function CalendarControls({
  view,
  date,
  cohorts,
  instructors,
  cohortId,
  instructorId,
}: {
  view: CalendarView;
  date: string;
  cohorts: { id: string; name: string; code: string }[];
  instructors: { id: string; name: string }[];
  cohortId?: string;
  instructorId?: string;
}) {
  const router = useRouter();

  function push(next: {
    view?: CalendarView;
    date?: string;
    cohortId?: string;
    instructorId?: string;
  }) {
    const params = new URLSearchParams();
    const nextView = next.view ?? view;
    const nextDate = next.date ?? date;
    const nextCohort = next.cohortId ?? cohortId ?? "";
    const nextInstructor = next.instructorId ?? instructorId ?? "";

    if (nextView !== "week") params.set("view", nextView);
    if (nextDate) params.set("date", nextDate);
    if (nextCohort) params.set("cohortId", nextCohort);
    if (nextInstructor) params.set("instructorId", nextInstructor);

    const query = params.toString();
    router.push(query ? `/dashboard/calendar?${query}` : "/dashboard/calendar");
  }

  function shift(direction: -1 | 1) {
    const [year, month, day] = date.split("-").map(Number);
    const anchor = new Date(Date.UTC(year!, month! - 1, day!));

    if (view === "month") {
      anchor.setUTCMonth(anchor.getUTCMonth() + direction);
    } else if (view === "week") {
      anchor.setUTCDate(anchor.getUTCDate() + direction * 7);
    } else {
      anchor.setUTCDate(anchor.getUTCDate() + direction);
    }

    push({ date: anchor.toISOString().slice(0, 10) });
  }

  const views: { key: CalendarView; label: string }[] = [
    { key: "day", label: "Day" },
    { key: "week", label: "Week" },
    { key: "month", label: "Month" },
  ];

  return (
    <div className="mb-5 flex flex-col gap-3 glass-panel glass-sheen rounded-3xl p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => shift(-1)}
          aria-label={`Previous ${view}`}
          className="press-soft rounded-xl border border-white/70 bg-white/45 p-2 text-slate-600 backdrop-blur-md transition hover:bg-white/75"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          onClick={() => push({ date: new Date().toISOString().slice(0, 10) })}
          className={buttonClass({ variant: "secondary", size: "sm" })}
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => shift(1)}
          aria-label={`Next ${view}`}
          className="press-soft rounded-xl border border-white/70 bg-white/45 p-2 text-slate-600 backdrop-blur-md transition hover:bg-white/75"
        >
          <ChevronRight size={16} />
        </button>

        <div className="glass-inset ml-2 flex rounded-xl p-1" role="tablist" aria-label="Calendar view">
          {views.map((option) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={view === option.key}
              onClick={() => push({ view: option.key })}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                view === option.key
                  ? "glass-strong text-uhms-navy"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="calendar-cohort">
          Filter by cohort
        </label>
        <select
          id="calendar-cohort"
          value={cohortId ?? ""}
          onChange={(event) => push({ cohortId: event.target.value })}
          className={cn(inputClass, "py-2 text-sm sm:w-52")}
        >
          <option value="">All cohorts</option>
          {cohorts.map((cohort) => (
            <option key={cohort.id} value={cohort.id}>
              {cohort.name} ({cohort.code})
            </option>
          ))}
        </select>

        {instructors.length > 0 ? (
          <>
            <label className="sr-only" htmlFor="calendar-instructor">
              Filter by instructor
            </label>
            <select
              id="calendar-instructor"
              value={instructorId ?? ""}
              onChange={(event) => push({ instructorId: event.target.value })}
              className={cn(inputClass, "py-2 text-sm sm:w-52")}
            >
              <option value="">All instructors</option>
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>
                  {instructor.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </div>
    </div>
  );
}
