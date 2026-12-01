import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  ListChecks,
  NotebookPen,
  Presentation,
  TrendingUp,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import {
  buttonClass,
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
  StatusBadge,
} from "@/src/components/uhms/primitives";

export const dynamic = "force-dynamic";

function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export default async function InstructorDashboardPage() {
  const session = await requireRole([UserRole.INSTRUCTOR]);
  const instructor = await prisma.instructor.findUnique({
    where: { userId: session.user.id },
    select: { id: true, employeeCode: true },
  });

  if (!instructor) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader title="Instructor dashboard" />
        <EmptyState
          title="No instructor profile"
          description="Your account has no instructor profile yet. Ask an administrator to link your teaching record."
        />
      </PageFrame>
    );
  }

  const today = utcDay();
  const tomorrow = new Date(today.getTime() + 86_400_000);

  const [cohorts, todayLessons, upcoming, unrecorded, pendingMarking, fridayTests, grades, projectReviews] =
    await Promise.all([
      prisma.cohort.findMany({
        where: { instructorId: instructor.id },
        orderBy: { name: "asc" },
        include: {
          enrollments: { where: { status: "ACTIVE" }, select: { studentId: true } },
          _count: { select: { teachingPlans: true } },
        },
      }),
      prisma.teachingPlanItem.findMany({
        where: {
          date: { gte: today, lt: tomorrow },
          plan: { cohort: { instructorId: instructor.id } },
        },
        orderBy: { title: "asc" },
        include: {
          plan: { select: { cohort: { select: { name: true, code: true } } } },
          record: { select: { status: true } },
        },
      }),
      prisma.teachingPlanItem.findMany({
        where: {
          date: { gte: tomorrow },
          plan: { cohort: { instructorId: instructor.id } },
        },
        orderBy: { date: "asc" },
        take: 5,
        include: {
          plan: { select: { cohort: { select: { name: true, code: true } } } },
          record: { select: { status: true } },
        },
      }),
      prisma.teachingPlanItem.findMany({
        where: {
          date: { lt: today },
          plan: { cohort: { instructorId: instructor.id } },
          record: { is: null },
        },
        orderBy: { date: "desc" },
        take: 5,
        include: {
          plan: { select: { cohort: { select: { name: true, code: true } } } },
        },
      }),
      prisma.submission.count({
        where: {
          status: "SUBMITTED",
          assignment: { cohort: { instructorId: instructor.id } },
        },
      }),
      prisma.assignment.findMany({
        where: {
          kind: "WEEKLY_TEST",
          status: "PUBLISHED",
          dueAt: { gte: today },
          cohort: { instructorId: instructor.id },
        },
        orderBy: { dueAt: "asc" },
        take: 3,
        include: { cohort: { select: { name: true, code: true } } },
      }),
      prisma.grade.findMany({
        where: {
          submission: { assignment: { cohort: { instructorId: instructor.id } } },
        },
        select: { score: true, maxScore: true },
      }),
      prisma.projectAssessment.count({
        where: {
          status: { not: "REVIEWED" },
          student: {
            enrollments: { some: { cohort: { instructorId: instructor.id } } },
          },
        },
      }),
    ]);

  const studentIds = new Set(
    cohorts.flatMap((cohort) => cohort.enrollments.map((entry) => entry.studentId)),
  );
  const averageScore =
    grades.length === 0
      ? null
      : Math.round(
          (grades.reduce((sum, grade) => sum + grade.score / grade.maxScore, 0) /
            grades.length) *
            100,
        );

  const cohortRows = cohorts.map((cohort) => ({
    id: cohort.id,
    name: cohort.name,
    code: cohort.code,
    students: cohort.enrollments.length,
    plans: cohort._count.teachingPlans,
    status: cohort.status,
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My teaching"
        title="Instructor workspace"
        description={`Live view of your cohorts, lessons and marking load. Employee ${instructor.employeeCode}.`}
        actions={
          <>
            <Link
              href="/dashboard/instructor/lessons"
              className={buttonClass({ variant: "primary" })}
            >
              <NotebookPen size={16} aria-hidden="true" />
              Record a lesson
            </Link>
            <Link
              href="/dashboard/instructor/marking"
              className={buttonClass({ variant: "secondary" })}
            >
              Marking queue
            </Link>
          </>
        }
      />

      <StatGrid columns={4}>
        <MetricCard
          label="My students"
          value={studentIds.size}
          detail={`${cohorts.length} cohort${cohorts.length === 1 ? "" : "s"} assigned`}
          icon={GraduationCap}
        />
        <MetricCard
          label="Today's lessons"
          value={todayLessons.length}
          detail={
            todayLessons.length === 0
              ? "Nothing scheduled today"
              : `${todayLessons.filter((lesson) => lesson.record).length} already recorded`
          }
          icon={CalendarDays}
        />
        <MetricCard
          label="Awaiting marking"
          value={pendingMarking}
          detail="Submitted work not yet graded"
          icon={ClipboardCheck}
          tone="amber"
        />
        <MetricCard
          label="Student average"
          value={averageScore === null ? "—" : `${averageScore}%`}
          detail={`${grades.length} marks recorded`}
          icon={TrendingUp}
          tone="emerald"
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Panel
          title="Today's teaching"
          description="Lessons scheduled for today from your approved and draft plans."
          actions={
            <Link href="/dashboard/calendar" className={buttonClass({ variant: "ghost", size: "sm" })}>
              Calendar
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {todayLessons.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No lessons today"
              description="Your next scheduled lesson appears in the upcoming panel."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {todayLessons.map((lesson) => (
                <li key={lesson.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{lesson.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {lesson.plan.cohort.name} ({lesson.plan.cohort.code})
                    </p>
                  </div>
                  <span className="ml-auto shrink-0">
                    <StatusBadge status={lesson.record ? lesson.record.status : "PLANNED"} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Upcoming lessons"
          description="Next scheduled sessions."
          actions={
            <Link
              href="/dashboard/instructor/lessons"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Lesson plans
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nothing upcoming"
              description="Generate a teaching plan to schedule the next lessons."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {upcoming.map((lesson) => (
                <li key={lesson.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-uhms-blue-soft px-2 py-1.5 text-uhms-blue">
                    <span className="text-[10px] font-semibold tracking-wide uppercase">
                      {lesson.date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                    </span>
                    <span className="text-base leading-tight font-bold">
                      {lesson.date.getUTCDate()}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{lesson.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {lesson.plan.cohort.code}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel title="Friday assessments" description="Published weekly tests coming up.">
          {fridayTests.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No Friday tests scheduled"
              description="Weekly tests created for your cohorts will be listed here."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {fridayTests.map((test) => (
                <li key={test.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{test.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {test.cohort.name} · due{" "}
                      {test.dueAt.toLocaleDateString("en-GB", {
                        weekday: "long",
                        day: "numeric",
                        month: "short",
                      })}
                    </p>
                  </div>
                  <span className="ml-auto shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    Assessment day
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Needs attention"
          description="Outstanding lesson records and project reviews."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <MetricCard
              label="Lessons without a record"
              value={unrecorded.length}
              detail="Past lessons not yet reported"
              icon={AlertTriangle}
              tone="rose"
            />
            <MetricCard
              label="Project reviews pending"
              value={projectReviews}
              detail="AI reports awaiting your score"
              icon={Presentation}
              tone="amber"
            />
          </div>
          {unrecorded.length > 0 ? (
            <ul className="mt-4 divide-y divide-white/50 border-t border-white/50 pt-1">
              {unrecorded.map((lesson) => (
                <li key={lesson.id} className="py-2.5">
                  <p className="text-sm font-medium text-slate-800">{lesson.title}</p>
                  <p className="text-xs text-slate-500">
                    {lesson.plan.cohort.code} ·{" "}
                    {lesson.date.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title="My cohorts"
        description="Cohorts assigned to you."
      >
        {cohortRows.length === 0 ? (
          <EmptyState
            title="No cohorts assigned"
            description="An administrator must assign cohorts to your instructor profile."
          />
        ) : (
          <DataTable
            caption="My cohorts"
            rows={cohortRows}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: "cohort",
                header: "Cohort",
                cell: (row) => (
                  <Link
                    href={`/dashboard/cohorts/${row.id}`}
                    className="font-semibold text-slate-900 hover:text-uhms-blue"
                  >
                    {row.name}
                    <span className="mt-0.5 block text-xs font-normal text-slate-500">
                      {row.code}
                    </span>
                  </Link>
                ),
              },
              {
                key: "students",
                header: "Active students",
                align: "right",
                cell: (row) => <span className="tabular-nums">{row.students}</span>,
              },
              {
                key: "plans",
                header: "Plans",
                align: "right",
                cell: (row) => <span className="tabular-nums">{row.plans}</span>,
              },
              {
                key: "status",
                header: "Status",
                align: "right",
                cell: (row) => <StatusBadge status={row.status} />,
              },
            ]}
          />
        )}
      </Panel>
    </PageFrame>
  );
}
