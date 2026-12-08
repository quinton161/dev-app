import Link from "next/link";
import { prisma } from "@/src/lib/prisma";
import {
  buttonClass, DataTable, EmptyState, MetricCard, PageFrame, PageHeader, Panel, StatGrid, TrendChart,
} from "@/src/components/uhms/primitives";

function displayPercent(numerator: number, denominator: number) {
  return denominator ? `${Math.round((numerator / denominator) * 100)}%` : "—";
}

export async function LeadershipOverview({
  academic = false,
  hubId,
  name,
}: {
  academic?: boolean;
  hubId?: string | null;
  name?: string | null;
}) {
  const hubScope = hubId ? { hubId } : {};
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const start = new Date(end.getTime() - 30 * 86_400_000);
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const [hubs, enrolments, lessons, drafts, curriculumDrafts, grades, recentEnrolments, recentActivity] = await Promise.all([
    prisma.hub.findMany({
      where: hubId ? { id: hubId } : {},
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        users: { where: { deletedAt: null, isActive: true }, select: { role: true } },
        _count: { select: { cohorts: { where: { status: "ACTIVE" } } } },
      },
    }),
    prisma.enrollment.groupBy({
      by: ["status"],
      where: { cohort: hubScope },
      _count: { _all: true },
    }),
    prisma.teachingPlanItem.findMany({
      where: { date: { gte: start, lt: end }, plan: { status: "APPROVED", cohort: hubScope } },
      select: {
        status: true,
        record: { select: { status: true, attendance: { select: { studentId: true, status: true } } } },
        attendance: { select: { studentId: true, status: true } },
        plan: { select: { cohort: { select: { hubId: true } } } },
      },
    }),
    prisma.teachingPlan.count({ where: { status: "DRAFT", cohort: hubScope } }),
    prisma.curriculumDocument.count({ where: { status: "DRAFT_READY", uploadedBy: hubScope } }),
    prisma.grade.findMany({
      where: { gradedAt: { gte: start, lt: end }, maxScore: { gt: 0 }, submission: { assignment: { cohort: hubScope } } },
      select: {
        score: true,
        maxScore: true,
        submission: { select: { assignment: { select: { cohort: { select: { hubId: true } } } } } },
      },
    }),
    academic ? [] : prisma.enrollment.findMany({
      where: { cohort: hubScope, enrolledAt: { gte: yearStart, lt: end } },
      select: { enrolledAt: true },
    }),
    academic ? [] : prisma.auditLog.findMany({
      where: hubId ? { actor: hubScope } : {},
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, action: true, entityType: true, createdAt: true },
    }),
  ]);
  const activity = new Map<string, { planned: number; delivered: number; present: number; recorded: number }>();
  for (const lesson of lessons) {
    const id = lesson.plan.cohort.hubId;
    const row = activity.get(id) ?? { planned: 0, delivered: 0, present: 0, recorded: 0 };
    row.planned += 1;
    if ((lesson.record?.status ?? lesson.status) === "COMPLETED") row.delivered += 1;
    const attendance = new Map(lesson.attendance.map((entry) => [entry.studentId, entry.status]));
    for (const entry of lesson.record?.attendance ?? []) attendance.set(entry.studentId, entry.status);
    for (const status of attendance.values()) {
      if (status === "EXCUSED") continue;
      row.recorded += 1;
      if (status === "PRESENT" || status === "LATE") row.present += 1;
    }
    activity.set(id, row);
  }
  const users = hubs.flatMap((hub) => hub.users);
  const cohorts = hubs.reduce((total, hub) => total + hub._count.cohorts, 0);
  const completed = enrolments.find((row) => row.status === "COMPLETED")?._count._all ?? 0;
  const withdrawn = enrolments.find((row) => row.status === "WITHDRAWN")?._count._all ?? 0;
  const delivered = [...activity.values()].reduce((total, row) => total + row.delivered, 0);
  const gradeTotals = new Map<string, { total: number; count: number }>();
  for (const grade of grades) {
    const id = grade.submission.assignment.cohort.hubId;
    const bucket = gradeTotals.get(id) ?? { total: 0, count: 0 };
    bucket.total += grade.score / grade.maxScore;
    bucket.count += 1;
    gradeTotals.set(id, bucket);
  }
  const monthlyCounts = new Map<string, number>();
  for (const { enrolledAt } of recentEnrolments) {
    const month = enrolledAt.toISOString().slice(0, 7);
    monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
  }
  const enrolmentTrend = Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(yearStart.getUTCFullYear(), yearStart.getUTCMonth() + index, 1));
    return {
      label: month.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
      value: monthlyCounts.get(month.toISOString().slice(0, 7)) ?? 0,
    };
  });

  return (
    <PageFrame>
      <PageHeader
        title={academic ? "Academic Coordinator" : "Super Admin"}
        description={`${name ? `Welcome, ${name}. ` : ""}${academic ? "Monitor curriculum delivery across hubs." : "Review activity across the selected hubs."}`}
        actions={
          <Link href={academic ? "/dashboard/curriculum" : "/dashboard/admin/analytics"} className={buttonClass()}>
            {academic ? "Review curriculum" : "View analytics"}
          </Link>
        }
      />
      <StatGrid columns={3}>
        <MetricCard label={academic ? "Curriculum drafts ready" : "Hubs in view"} value={academic ? curriculumDrafts : hubs.length} />
        <MetricCard label="Active students" value={users.filter((user) => user.role === "STUDENT").length} />
        <MetricCard label="Active instructors" value={users.filter((user) => user.role === "INSTRUCTOR").length} />
        <MetricCard label="Active cohorts" value={cohorts} />
        {academic ? (
          <>
            <MetricCard label="Lessons delivered" value={displayPercent(delivered, lessons.length)} detail="Of approved lessons in the last 30 days" />
            <MetricCard label="Draft teaching plans" value={drafts} />
          </>
        ) : (
          <>
            <MetricCard label="Enrolment completion" value={displayPercent(completed, completed + withdrawn)} detail="Of completed or withdrawn enrolments" />
            <MetricCard label="Active users" value={users.length} />
          </>
        )}
      </StatGrid>
      <Panel className="mt-6" title={academic ? "Curriculum delivery by hub" : "Hub performance"} description="Approved lessons and recorded attendance over the last 30 days.">
        {hubs.length ? (
          <DataTable
            caption="Hub comparison"
            rows={hubs}
            getRowKey={(hub) => hub.id}
            columns={[
              { key: "hub", header: "Hub", cell: (hub) => hub.name },
              { key: "cohorts", header: "Active cohorts", cell: (hub) => hub._count.cohorts },
              { key: "planned", header: "Lessons planned", cell: (hub) => activity.get(hub.id)?.planned ?? 0 },
              { key: "delivered", header: "Lessons delivered", cell: (hub) => activity.get(hub.id)?.delivered ?? 0 },
              { key: "grade", header: "Average grade", cell: (hub) => {
                const row = gradeTotals.get(hub.id);
                return row ? displayPercent(row.total, row.count) : "—";
              } },
              {
                key: "attendance",
                header: "Attendance",
                cell: (hub) => {
                  const row = activity.get(hub.id);
                  return row ? displayPercent(row.present, row.recorded) : "—";
                },
              },
            ]}
          />
        ) : <EmptyState title="No hubs available" description="Hub activity will appear here when a hub is available." />}
      </Panel>
      {!academic ? (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Panel title="Student enrolment" description="New enrolments by month over the last 12 months.">
            {recentEnrolments.length ? <TrendChart points={enrolmentTrend} label="Monthly enrolments" /> : <EmptyState title="No enrolments in this period" description="New enrolments will appear here as cohorts admit students." />}
          </Panel>
          <Panel title="Recent system activity">
            {recentActivity.length ? (
              <ul className="divide-y divide-hairline">
                {recentActivity.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <span className="font-medium capitalize">{entry.action.replaceAll("_", " ").toLowerCase()} · {entry.entityType}</span>
                    <time className="text-slate-600" dateTime={entry.createdAt.toISOString()}>{entry.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</time>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No recent activity" description="Audited activity will appear here as records change." />}
          </Panel>
        </div>
      ) : null}
      <Panel className="mt-6" title={academic ? "Academic review" : "Quick actions"}>
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard/teaching-plans" className={buttonClass({ variant: "secondary" })}>Teaching plans</Link>
          <Link href={academic ? "/dashboard/admin/tracking" : "/dashboard/staff"} className={buttonClass({ variant: "secondary" })}>
            {academic ? "Student performance" : "Manage users"}
          </Link>
          <Link href="/dashboard/calendar" className={buttonClass({ variant: "secondary" })}>Academic calendar</Link>
        </div>
      </Panel>
    </PageFrame>
  );
}
