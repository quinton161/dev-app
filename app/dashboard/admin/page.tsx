import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  Layers,
  ListChecks,
  Presentation,
  TrendingUp,
  UserRoundCheck,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  BarChart,
  buttonClass,
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
  StatusBadge,
  TrendChart,
} from "@/src/components/uhms/primitives";

export const dynamic = "force-dynamic";

// Lesson dates are stored at UTC midnight, so the window must use UTC too.
function startOfToday() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
}

export default async function AdminDashboardPage() {
  const session = await requireRole([
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.ACADEMIC_COORDINATOR,
  ]);
  const hubFilter = await activeHubFilter(session);
  const cohortRelationFilter = { cohort: hubFilter };

  const today = startOfToday();
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + 14);
  const eightWeeksAgo = new Date(today);
  eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 56);

  const [
    studentCount,
    instructorCount,
    curriculumCount,
    activeCohortCount,
    activeEnrollmentCount,
    publishedAssignments,
    draftPlans,
    pendingProjects,
    grades,
    upcoming,
    cohorts,
  ] = await Promise.all([
    prisma.student.count({ where: { user: hubFilter } }),
    prisma.instructor.count({ where: { user: { ...hubFilter, isActive: true } } }),
    prisma.curriculum.count({ where: { ...hubFilter, isActive: true } }),
    prisma.cohort.count({ where: { ...hubFilter, status: "ACTIVE" } }),
    prisma.enrollment.count({ where: { ...cohortRelationFilter, status: "ACTIVE" } }),
    prisma.assignment.count({ where: { ...cohortRelationFilter, status: "PUBLISHED" } }),
    prisma.teachingPlan.count({ where: { ...cohortRelationFilter, status: "DRAFT" } }),
    prisma.projectAssessment.count({
      where: {
        status: { not: "REVIEWED" },
        student: { user: hubFilter },
      },
    }),
    prisma.grade.findMany({
      where: {
        gradedAt: { gte: eightWeeksAgo },
        submission: { assignment: cohortRelationFilter },
      },
      select: { score: true, maxScore: true, gradedAt: true },
    }),
    prisma.teachingPlanItem.findMany({
      where: {
        date: { gte: today, lte: horizon },
        plan: { status: "APPROVED", ...cohortRelationFilter },
      },
      orderBy: { date: "asc" },
      take: 8,
      include: {
        plan: {
          select: {
            status: true,
            cohort: { select: { name: true, code: true } },
            curriculum: { select: { name: true } },
          },
        },
      },
    }),
    prisma.cohort.findMany({
      where: hubFilter,
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      take: 6,
      include: {
        instructor: { select: { user: { select: { firstName: true, lastName: true } } } },
        _count: { select: { enrollments: true, teachingPlans: true } },
      },
    }),
  ]);

  const gradedCount = grades.length;
  const averageScore =
    gradedCount === 0
      ? null
      : Math.round(
          (grades.reduce((sum, grade) => sum + grade.score / grade.maxScore, 0) /
            gradedCount) *
            100,
        );

  const weekBuckets = new Map<string, { total: number; count: number }>();
  for (const grade of grades) {
    const start = new Date(grade.gradedAt);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const key = start.toISOString().slice(0, 10);
    const bucket = weekBuckets.get(key) ?? { total: 0, count: 0 };
    bucket.total += (grade.score / grade.maxScore) * 100;
    bucket.count += 1;
    weekBuckets.set(key, bucket);
  }

  const trend = Array.from(weekBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, bucket]) => ({
      label: new Date(`${week}T00:00:00.000Z`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      }),
      value: Math.round(bucket.total / bucket.count),
    }));

  const cohortRows = cohorts.map((cohort) => ({
    id: cohort.id,
    name: cohort.name,
    code: cohort.code,
    status: cohort.status,
    instructor: cohort.instructor
      ? `${cohort.instructor.user.firstName} ${cohort.instructor.user.lastName}`
      : "Unassigned",
    enrolled: cohort._count.enrollments,
    plans: cohort._count.teachingPlans,
    startDate: cohort.startDate,
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Institution overview"
        title="Administration"
        description="Live academic operations across every hub, cohort, curriculum track and assessment."
        actions={
          <>
            <Link
              href="/dashboard/admin/assessments"
              className={buttonClass({ variant: "primary" })}
            >
              <ListChecks size={16} aria-hidden="true" />
              Manage assessments
            </Link>
            <Link
              href="/dashboard/admin/analytics"
              className={buttonClass({ variant: "secondary" })}
            >
              View analytics
            </Link>
          </>
        }
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Total students"
          value={studentCount}
          detail={`${activeEnrollmentCount} active enrolments`}
          icon={GraduationCap}
        />
        <MetricCard
          label="Active instructors"
          value={instructorCount}
          detail="Accounts able to teach"
          icon={Presentation}
          tone="emerald"
        />
        <MetricCard
          label="Curriculum tracks"
          value={curriculumCount}
          detail={`${activeCohortCount} cohort${activeCohortCount === 1 ? "" : "s"} active`}
          icon={BookOpen}
          tone="slate"
        />
        <MetricCard
          label="Published assessments"
          value={publishedAssignments}
          detail={`${draftPlans} plan${draftPlans === 1 ? "" : "s"} awaiting approval`}
          icon={ClipboardCheck}
          tone="amber"
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Panel
          title="Student performance"
          description="Average assessment score, last eight weeks."
          actions={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
              <TrendingUp size={13} aria-hidden="true" />
              {averageScore === null ? "No marks" : `${averageScore}% overall`}
            </span>
          }
        >
          {trend.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No graded work yet"
              description="Performance trends appear once instructors record the first assessment marks."
            />
          ) : (
            <TrendChart points={trend} label="Weekly average score (%)" height={150} />
          )}
        </Panel>

        <Panel
          title="Upcoming academic activities"
          description="Next fourteen days from the approved teaching calendar."
          actions={
            <Link
              href="/dashboard/calendar"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Calendar
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Nothing scheduled"
              description="Approve a teaching plan to populate the upcoming academic calendar."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {upcoming.map((item) => {
                const isAssessmentDay = item.date.getUTCDay() === 5;
                return (
                  <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span
                      className={
                        isAssessmentDay
                          ? "flex w-14 shrink-0 flex-col items-center rounded-xl bg-amber-50 px-2 py-1.5 text-amber-800"
                          : "flex w-14 shrink-0 flex-col items-center rounded-xl bg-uhms-blue-soft px-2 py-1.5 text-uhms-blue"
                      }
                    >
                      <span className="text-[10px] font-semibold tracking-wide uppercase">
                        {item.date.toLocaleDateString("en-GB", { weekday: "short" })}
                      </span>
                      <span className="text-lg leading-tight font-bold">
                        {item.date.getUTCDate()}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {item.plan.cohort.name} · {item.plan.curriculum?.name ?? "No curriculum"}
                      </p>
                    </div>
                    <span className="ml-auto shrink-0">
                      <StatusBadge status={isAssessmentDay ? "WEEKLY_TEST" : item.status} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Panel
          title="Cohorts"
          description="Enrolment and planning status per cohort."
          actions={
            <Link
              href="/dashboard/cohorts"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              All cohorts
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {cohortRows.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No cohorts yet"
              description="Create a cohort to begin enrolling students and planning teaching."
            />
          ) : (
            <DataTable
              caption="Cohorts"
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
                  key: "instructor",
                  header: "Instructor",
                  cell: (row) => <span className="text-slate-600">{row.instructor}</span>,
                },
                {
                  key: "students",
                  header: "Students",
                  align: "right",
                  cell: (row) => <span className="tabular-nums">{row.enrolled}</span>,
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

        <Panel title="Assessment pipeline" description="Where academic work currently sits.">
          <div className="grid gap-4 sm:grid-cols-2">
            <MetricCard
              label="Awaiting project review"
              value={pendingProjects}
              detail="GitHub project assessments"
              icon={UserRoundCheck}
              tone="amber"
            />
            <MetricCard
              label="Graded submissions"
              value={gradedCount}
              detail={averageScore === null ? "No marks recorded" : `${averageScore}% average`}
              icon={ClipboardCheck}
              tone="emerald"
            />
          </div>
          <div className="mt-5">
            <BarChart
              label="Assessment pipeline"
              data={[
                { label: "Published assessments", value: publishedAssignments },
                { label: "Plans awaiting approval", value: draftPlans, tone: "amber" },
                { label: "Pending project reviews", value: pendingProjects, tone: "rose" },
              ]}
            />
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Student management", href: "/dashboard/students", detail: "Registrations and profiles" },
          { label: "Curriculum", href: "/dashboard/curriculum", detail: "Tracks, modules and documents" },
          { label: "Curriculum planner", href: "/dashboard/teaching-plans", detail: "Draft and approve weekly plans" },
          { label: "Results & grades", href: "/dashboard/admin/grades", detail: "Marks and project reports" },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="group glass-panel glass-sheen rounded-3xl p-5 transition hover:border-blue-200 hover:shadow-raised"
          >
            <span className="flex items-center justify-between text-sm font-semibold text-slate-900">
              {link.label}
              <ArrowRight
                size={15}
                aria-hidden="true"
                className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-uhms-blue"
              />
            </span>
            <span className="mt-1.5 block text-sm text-slate-500">{link.detail}</span>
          </Link>
        ))}
      </div>
    </PageFrame>
  );
}
