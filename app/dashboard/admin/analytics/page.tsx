import {
  BookOpenCheck,
  Building2,
  GraduationCap,
  ListChecks,
  Presentation,
  Target,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { institutionReportingRoles } from "@/src/lib/assignment-access";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  BarChart,
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  ProgressBar,
  StatGrid,
  TrendChart,
  formatLabel,
} from "@/src/components/uhms/primitives";

export const dynamic = "force-dynamic";

export default async function AcademicAnalyticsPage() {
  const session = await requireRole(institutionReportingRoles);
  const hubFilter = await activeHubFilter(session);
  const cohortRelationFilter = { cohort: hubFilter };

  const [
    enrollments,
    grades,
    cohorts,
    curricula,
    instructors,
    planItems,
    outstandingAssignments,
  ] = await Promise.all([
    prisma.enrollment.groupBy({
      by: ["status"],
      where: cohortRelationFilter,
      _count: { _all: true },
    }),
    prisma.grade.findMany({
      where: { submission: { assignment: cohortRelationFilter } },
      select: {
        score: true,
        maxScore: true,
        gradedAt: true,
        submission: {
          select: {
            studentId: true,
            assignment: {
              select: {
                kind: true,
                cohort: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.cohort.findMany({
      where: hubFilter,
      select: {
        id: true,
        name: true,
        status: true,
        _count: { select: { enrollments: true, teachingPlans: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.curriculum.findMany({
      where: { ...hubFilter, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        type: true,
        modules: {
          select: {
            learningOutcomes: true,
            topics: { select: { id: true, learningOutcomes: true } },
          },
        },
      },
    }),
    prisma.instructor.findMany({
      where: { user: hubFilter },
      select: {
        id: true,
        employeeCode: true,
        user: { select: { firstName: true, lastName: true } },
        cohorts: { select: { id: true, name: true } },
        teachingPlans: {
          select: {
            status: true,
            items: { select: { status: true } },
          },
        },
      },
      orderBy: { employeeCode: "asc" },
    }),
    prisma.teachingPlanItem.findMany({
      where: { plan: cohortRelationFilter },
      select: { status: true, topicId: true, moduleId: true },
    }),
    prisma.assignment.findMany({
      where: {
        ...cohortRelationFilter,
        status: "PUBLISHED",
        dueAt: { lt: new Date() },
      },
      select: {
        id: true,
        title: true,
        dueAt: true,
        cohort: {
          select: {
            name: true,
            enrollments: { where: { status: "ACTIVE" }, select: { id: true } },
          },
        },
        _count: { select: { submissions: true } },
      },
    }),
  ]);

  const enrollmentTotal = enrollments.reduce((sum, row) => sum + row._count._all, 0);
  const completedEnrollments =
    enrollments.find((row) => row.status === "COMPLETED")?._count._all ?? 0;
  const completionRate =
    enrollmentTotal === 0 ? 0 : Math.round((completedEnrollments / enrollmentTotal) * 100);

  const averageScore =
    grades.length === 0
      ? null
      : Math.round(
          (grades.reduce((sum, grade) => sum + grade.score / grade.maxScore, 0) /
            grades.length) *
            100,
        );

  const perCohort = new Map<string, { label: string; total: number; count: number }>();
  for (const grade of grades) {
    const cohort = grade.submission.assignment.cohort;
    const bucket = perCohort.get(cohort.id) ?? { label: cohort.name, total: 0, count: 0 };
    bucket.total += (grade.score / grade.maxScore) * 100;
    bucket.count += 1;
    perCohort.set(cohort.id, bucket);
  }
  const cohortPerformance = Array.from(perCohort.values())
    .map((bucket) => ({
      label: bucket.label,
      value: Math.round(bucket.total / bucket.count),
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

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
    .slice(-8)
    .map(([week, bucket]) => ({
      label: new Date(`${week}T00:00:00.000Z`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      }),
      value: Math.round(bucket.total / bucket.count),
    }));

  const topicsPlanned = new Set(
    planItems.map((item) => item.topicId).filter((id): id is string => Boolean(id)),
  );
  const topicsDelivered = new Set(
    planItems
      .filter((item) => item.status === "COMPLETED")
      .map((item) => item.topicId)
      .filter((id): id is string => Boolean(id)),
  );

  const coverage = curricula.map((curriculum) => {
    const topics = curriculum.modules.flatMap((module) => module.topics);
    const planned = topics.filter((topic) => topicsPlanned.has(topic.id)).length;
    const delivered = topics.filter((topic) => topicsDelivered.has(topic.id)).length;
    return {
      id: curriculum.id,
      name: curriculum.name,
      type: curriculum.type,
      total: topics.length,
      planned,
      delivered,
      modules: curriculum.modules.length,
      outcomes: curriculum.modules.reduce(
        (sum, module) => sum + module.learningOutcomes.length,
        0,
      ),
    };
  });

  const instructorRows = instructors.map((instructor) => {
    const items = instructor.teachingPlans.flatMap((plan) => plan.items);
    const delivered = items.filter((item) => item.status === "COMPLETED").length;
    return {
      id: instructor.id,
      name: `${instructor.user.firstName} ${instructor.user.lastName}`,
      employeeCode: instructor.employeeCode,
      cohorts: instructor.cohorts.length,
      plans: instructor.teachingPlans.length,
      approved: instructor.teachingPlans.filter((plan) => plan.status === "APPROVED").length,
      delivered,
      lessons: items.length,
      rate: items.length === 0 ? 0 : Math.round((delivered / items.length) * 100),
    };
  });

  const outstanding = outstandingAssignments
    .map((assignment) => ({
      id: assignment.id,
      title: assignment.title,
      cohort: assignment.cohort.name,
      dueAt: assignment.dueAt,
      submitted: assignment._count.submissions,
      expected: assignment.cohort.enrollments.length,
    }))
    .sort((a, b) => b.expected - b.submitted - (a.expected - a.submitted))
    .slice(0, 6);

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Reporting"
        title="Academic analytics"
        description="Completion, performance, coverage and delivery indicators calculated from live records."
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Enrolment completion"
          value={`${completionRate}%`}
          detail={`${completedEnrollments} of ${enrollmentTotal} enrolments completed`}
          icon={Target}
          tone="emerald"
        />
        <MetricCard
          label="Average score"
          value={averageScore === null ? "—" : `${averageScore}%`}
          detail={`${grades.length} graded submission${grades.length === 1 ? "" : "s"}`}
          icon={TrendingUp}
        />
        <MetricCard
          label="Topics delivered"
          value={`${topicsDelivered.size}/${topicsPlanned.size}`}
          detail="Delivered vs. planned topics"
          icon={BookOpenCheck}
          tone="slate"
        />
        <MetricCard
          label="Active cohorts"
          value={cohorts.filter((cohort) => cohort.status === "ACTIVE").length}
          detail={`${instructors.length} instructors on record`}
          icon={Building2}
          tone="amber"
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Weekly performance trend" description="Average score per teaching week.">
          {trend.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No marks recorded"
              description="Weekly performance appears as soon as assessments are graded."
            />
          ) : (
            <TrendChart points={trend} label="Average score (%)" height={160} />
          )}
        </Panel>

        <Panel title="Performance by cohort" description="Average score per cohort, highest first.">
          {cohortPerformance.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No cohort results yet"
              description="Graded assessments are required before cohort comparisons are available."
            />
          ) : (
            <BarChart label="Average score by cohort" data={cohortPerformance} valueSuffix="%" />
          )}
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title="Curriculum coverage"
        description="How much of each curriculum is planned into teaching and actually delivered."
      >
        {coverage.length === 0 ? (
          <EmptyState
            icon={BookOpenCheck}
            title="No active curriculum"
            description="Create a curriculum track to measure coverage."
          />
        ) : (
          <ul className="space-y-5">
            {coverage.map((item) => (
              <li key={item.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatLabel(item.type)} · {item.modules} modules · {item.total} topics ·{" "}
                      {item.outcomes} module outcomes
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 tabular-nums">
                    {item.delivered} delivered / {item.planned} planned / {item.total} topics
                  </p>
                </div>
                <div className="mt-2 space-y-1.5">
                  <ProgressBar
                    value={item.planned}
                    max={Math.max(1, item.total)}
                    label={`${item.name}: planned topics`}
                  />
                  <ProgressBar
                    value={item.delivered}
                    max={Math.max(1, item.total)}
                    tone="emerald"
                    label={`${item.name}: delivered topics`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Panel
          title="Instructor delivery"
          description="Plans created, approved and lessons marked delivered."
        >
          {instructorRows.length === 0 ? (
            <EmptyState
              icon={Presentation}
              title="No instructors"
              description="Create instructor accounts to track teaching delivery."
            />
          ) : (
            <DataTable
              caption="Instructor delivery"
              dense
              rows={instructorRows}
              getRowKey={(row) => row.id}
              columns={[
                {
                  key: "instructor",
                  header: "Instructor",
                  cell: (row) => (
                    <>
                      <span className="font-semibold text-slate-900">{row.name}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {row.employeeCode}
                      </span>
                    </>
                  ),
                },
                {
                  key: "cohorts",
                  header: "Cohorts",
                  align: "right",
                  cell: (row) => <span className="tabular-nums">{row.cohorts}</span>,
                },
                {
                  key: "plans",
                  header: "Plans",
                  align: "right",
                  cell: (row) => (
                    <span className="tabular-nums">
                      {row.plans}
                      <span className="ml-1 text-xs text-slate-500">({row.approved} approved)</span>
                    </span>
                  ),
                },
                {
                  key: "delivery",
                  header: "Delivered",
                  align: "right",
                  cell: (row) => (
                    <span className="tabular-nums">
                      {row.delivered}/{row.lessons}
                    </span>
                  ),
                },
                {
                  key: "rate",
                  header: "Rate",
                  align: "right",
                  cell: (row) => (
                    <span className="font-semibold tabular-nums text-slate-900">{row.rate}%</span>
                  ),
                },
              ]}
            />
          )}
        </Panel>

        <Panel
          title="Outstanding submissions"
          description="Published assessments past their due date with missing work."
        >
          {outstanding.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No outstanding work"
              description="Every published assessment has all expected submissions."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {outstanding.map((assignment) => {
                const missing = Math.max(0, assignment.expected - assignment.submitted);
                return (
                  <li key={assignment.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-slate-900">{assignment.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {assignment.cohort} · due{" "}
                      {assignment.dueAt.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}
                    </p>
                    <p className="mt-1 text-xs font-medium text-rose-700">
                      {missing} submission{missing === 1 ? "" : "s"} outstanding
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </PageFrame>
  );
}
