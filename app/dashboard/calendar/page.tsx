import { Suspense } from "react";
import type { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  DashboardLoadingState,
  DashboardPageHeader,
} from "../dashboard-foundations";
import {
  EmptyState,
  PageFrame,
  Panel,
  StatusBadge,
} from "@/src/components/uhms/primitives";
import CalendarControls, { type CalendarView } from "./calendar-controls";
import { cn } from "@/src/components/uhms/cn";
import { INSTITUTION_TIME_ZONE } from "@/src/lib/time-zone";
import { dedupeOverlappingPlans, lessonTimeRange } from "@/src/lib/lesson-schedule";

const allowedRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
  UserRole.STUDENT,
];

type CalendarSearchParams = {
  view?: string;
  date?: string;
  cohortId?: string;
  instructorId?: string;
};

const DAY_MS = 86_400_000;

function parseIsoDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const today = new Date();
    return new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime())
    ? new Date(new Date().toISOString().slice(0, 10))
    : parsed;
}

function startOfWeek(date: Date) {
  const start = new Date(date);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

export default function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<CalendarSearchParams>;
}) {
  return (
    <Suspense fallback={<DashboardLoadingState label="Loading calendar..." />}>
      <CalendarContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CalendarContent({
  searchParams,
}: {
  searchParams: Promise<CalendarSearchParams>;
}) {
  const session = await requireRole(allowedRoles);
  const params = await searchParams;
  const hubFilter = await activeHubFilter(session);

  const view: CalendarView =
    params.view === "day" || params.view === "month" ? params.view : "week";
  const anchor = parseIsoDate(params.date);

  let rangeStart: Date;
  let rangeEnd: Date;

  if (view === "month") {
    const firstOfMonth = new Date(
      Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1),
    );
    rangeStart = startOfWeek(firstOfMonth);
    rangeEnd = new Date(rangeStart.getTime() + 41 * DAY_MS);
  } else if (view === "week") {
    rangeStart = startOfWeek(anchor);
    rangeEnd = new Date(rangeStart.getTime() + 6 * DAY_MS);
  } else {
    rangeStart = anchor;
    rangeEnd = anchor;
  }

  // Cohort scope for the signed-in role.
  let cohortScope: Prisma.CohortWhereInput = hubFilter;
  if (session.user.role === UserRole.STUDENT) {
    cohortScope = {
      ...hubFilter,
      enrollments: {
        some: { status: "ACTIVE", student: { userId: session.user.id } },
      },
    };
  } else if (session.user.role === UserRole.INSTRUCTOR) {
    cohortScope = { ...hubFilter, instructor: { userId: session.user.id } };
  }

  const [cohorts, instructors, rawItems, account] = await Promise.all([
    prisma.cohort.findMany({
      where: cohortScope,
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
    session.user.role === UserRole.STUDENT
      ? Promise.resolve([])
      : prisma.instructor.findMany({
          where: { user: hubFilter },
          orderBy: { user: { firstName: "asc" } },
          select: {
            id: true,
            user: { select: { firstName: true, lastName: true } },
          },
        }),
    prisma.teachingPlanItem.findMany({
      where: {
        date: { gte: rangeStart, lte: rangeEnd },
        plan: {
          ...(params.cohortId ? { cohortId: params.cohortId } : {}),
          // Students only ever see approved teaching calendars.
          ...(session.user.role === UserRole.STUDENT
            ? { status: "APPROVED" }
            : {}),
          ...(session.user.role === UserRole.STUDENT ||
          session.user.role === UserRole.INSTRUCTOR
            ? { cohort: cohortScope }
            : { cohort: cohortScope }),
          ...(params.instructorId ? { instructorId: params.instructorId } : {}),
        },
      },
      orderBy: [{ date: "asc" }, { title: "asc" }],
      include: {
        plan: {
          select: {
            id: true,
            title: true,
            status: true,
            approvedAt: true,
            cohort: { select: { id: true, name: true, code: true } },
            instructor: {
              select: { user: { select: { firstName: true, lastName: true } } },
            },
            curriculum: { select: { name: true } },
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { timeZone: true },
    }),
  ]);

  // One lesson per cohort per day, newest approved plan wins, so overlapping
  // approvals never duplicate what a student is expected to learn.
  const items = dedupeOverlappingPlans(rawItems);

  // Lesson instants are stored in UTC; each viewer reads them in their zone.
  const displayZone = account?.timeZone || INSTITUTION_TIME_ZONE;
  const timeLabel = (item: (typeof items)[number]) =>
    lessonTimeRange(item, displayZone);

  const byDay = new Map<string, typeof items>();
  for (const item of items) {
    const key = item.date.toISOString().slice(0, 10);
    const bucket = byDay.get(key) ?? [];
    bucket.push(item);
    byDay.set(key, bucket);
  }

  const days =
    view === "day"
      ? [rangeStart]
      : Array.from(
          { length: Math.round((rangeEnd.getTime() - rangeStart.getTime()) / DAY_MS) + 1 },
          (_, index) => new Date(rangeStart.getTime() + index * DAY_MS),
        );

  const rangeLabel =
    view === "day"
      ? anchor.toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })
      : view === "week"
        ? `${rangeStart.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} – ${rangeEnd.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
        : anchor.toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          });

  const anchorMonth = anchor.getUTCMonth();
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <PageFrame>
      <DashboardPageHeader
        eyebrow="Academic management"
        title="Learning calendar"
        description="Daily, weekly and monthly teaching activity. Monday to Thursday carry lessons; Friday is reserved for weekly assessments."
      />

      <CalendarControls
        view={view}
        date={anchor.toISOString().slice(0, 10)}
        cohorts={cohorts}
        instructors={instructors.map((instructor) => ({
          id: instructor.id,
          name: `${instructor.user.firstName} ${instructor.user.lastName}`,
        }))}
        cohortId={params.cohortId}
        instructorId={params.instructorId}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900">{rangeLabel}</h2>
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-uhms-blue" aria-hidden="true" />
            Lesson
          </span>
          <span className="hidden sm:inline">Times shown in {displayZone}</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
            Friday assessment
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Nothing scheduled in this period"
          description="Teaching-plan lessons for your cohorts appear here. Change the date range, clear the filters or generate a plan."
        />
      ) : view === "month" ? (
        <div className="overflow-hidden glass-panel glass-sheen rounded-3xl">
          <div className="grid grid-cols-7 border-b bg-white/35 backdrop-blur-md">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase"
              >
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const iso = day.toISOString().slice(0, 10);
              const dayItems = byDay.get(iso) ?? [];
              const outside = day.getUTCMonth() !== anchorMonth;
              const isFriday = day.getUTCDay() === 5;
              return (
                <div
                  key={iso}
                  className={cn(
                    "min-h-24 border-r border-b border-white/50 p-2 last:border-r-0",
                    outside && "bg-white/20",
                    isFriday && "bg-amber-500/[0.06]",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        "text-xs font-semibold",
                        outside ? "text-slate-400" : "text-slate-700",
                        iso === todayIso &&
                          "flex h-6 w-6 items-center justify-center rounded-full bg-uhms-blue text-white",
                      )}
                    >
                      {day.getUTCDate()}
                    </span>
                    {isFriday ? (
                      <span className="text-[9px] font-bold tracking-wide text-amber-700 uppercase">
                        Test
                      </span>
                    ) : null}
                  </div>
                  <ul className="space-y-1">
                    {dayItems.slice(0, 3).map((item) => (
                      <li
                        key={item.id}
                        className={cn(
                          "truncate rounded-md px-1.5 py-1 text-[11px] font-medium",
                          isFriday
                            ? "bg-amber-500/15 text-amber-900"
                            : "bg-blue-500/10 text-uhms-navy",
                        )}
                        title={item.title}
                      >
                        {item.title}
                      </li>
                    ))}
                    {dayItems.length > 3 ? (
                      <li className="px-1.5 text-[10px] font-semibold text-slate-500">
                        +{dayItems.length - 3} more
                      </li>
                    ) : null}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      ) : view === "week" ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
          {days.map((day) => {
            const iso = day.toISOString().slice(0, 10);
            const dayItems = byDay.get(iso) ?? [];
            const isFriday = day.getUTCDay() === 5;
            return (
              <section
                key={iso}
                aria-label={day.toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                })}
                className={cn(
                  "glass-tile rounded-2xl p-3",
                  isFriday
                    ? "border-amber-300/50 bg-amber-500/10"
                    : "bg-white/45 backdrop-blur-md",
                )}
              >
                <header className="mb-2 flex items-baseline justify-between gap-2">
                  <p className="text-[11px] font-semibold tracking-[0.12em] uppercase">
                    <span className={isFriday ? "text-amber-800" : "text-slate-500"}>
                      {day.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                    </span>
                    <span className="mt-0.5 block text-lg font-bold text-slate-900">
                      {day.getUTCDate()}
                    </span>
                  </p>
                  {isFriday ? (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                      Assessment
                    </span>
                  ) : null}
                </header>
                {dayItems.length === 0 ? (
                  <p className="text-xs text-slate-400">No lessons</p>
                ) : (
                  <ul className="space-y-2">
                    {dayItems.map((item) => (
                      <li
                        key={item.id}
                        className={cn(
                          "rounded-xl border px-2.5 py-2",
                          isFriday
                            ? "border-amber-300/60 bg-white/70 backdrop-blur-md"
                            : "border-white/70 bg-white/50 backdrop-blur-md",
                        )}
                      >
                        <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {item.plan.cohort.code}
                          {timeLabel(item) ? ` · ${timeLabel(item)}` : ""}
                        </p>
                        <div className="mt-1.5">
                          <StatusBadge status={item.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {(byDay.get(anchor.toISOString().slice(0, 10)) ?? []).map((item) => (
            <Panel
              key={item.id}
              title={item.title}
              description={`${item.plan.cohort.name} (${item.plan.cohort.code}) · ${item.plan.curriculum?.name ?? "No curriculum"}${timeLabel(item) ? ` · ${timeLabel(item)}` : ""}`}
              actions={
                <div className="flex items-center gap-2">
                  {item.date.getUTCDay() === 5 ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                      Friday assessment
                    </span>
                  ) : null}
                  <StatusBadge status={item.status} />
                </div>
              }
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">
                    Learning objectives
                  </h3>
                  {item.objectives.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No objectives recorded.</p>
                  ) : (
                    <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
                      {item.objectives.map((objective) => (
                        <li key={objective}>{objective}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">
                    Activities
                  </h3>
                  {item.activities.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No activities recorded.</p>
                  ) : (
                    <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
                      {item.activities.map((activity) => (
                        <li key={activity}>{activity}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              {item.plan.instructor ? (
                <p className="mt-4 border-t border-white/50 pt-3 text-xs text-slate-500">
                  Instructor: {item.plan.instructor.user.firstName}{" "}
                  {item.plan.instructor.user.lastName}
                </p>
              ) : null}
            </Panel>
          ))}
          {items.length === 0 ? (
            <EmptyState
              title="No lessons on this day"
              description="Choose another date or clear the filters."
            />
          ) : null}
        </div>
      )}
    </PageFrame>
  );
}
