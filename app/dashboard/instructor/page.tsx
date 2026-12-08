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
import { trackingThresholds } from "@/src/lib/academic-records";
import { lessonTimeRange } from "@/src/lib/lesson-schedule";
import { INSTITUTION_TIME_ZONE } from "@/src/lib/time-zone";
import { instructorProjectAssessmentWhere } from "@/src/lib/student-record-access";
import {
  buttonClass,
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  ProgressBar,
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
  const assignedCohort = { instructorId: instructor.id, hubId: session.user.hubId };
  const assignedProjects = {
    AND: [
      instructorProjectAssessmentWhere(session.user.id, session.user.hubId),
      { student: { enrollments: { some: { status: "ACTIVE" as const, cohort: assignedCohort } } } },
    ],
  };

  const [cohorts, todayLessons, upcoming, unrecorded, pendingMarking, fridayTests, projectReviews, roster, markingQueue, projectCount, scheduledTopics] =
    await Promise.all([
      prisma.cohort.findMany({
        where: assignedCohort,
        orderBy: { name: "asc" },
        include: {
          enrollments: { where: { status: "ACTIVE" }, select: { studentId: true } },
          _count: { select: { teachingPlans: true } },
        },
      }),
      prisma.teachingPlanItem.findMany({
        where: {
          date: { gte: today, lt: tomorrow },
          plan: { cohort: assignedCohort },
        },
        orderBy: [{ startMinutes: "asc" }, { title: "asc" }],
        include: {
          plan: { select: { cohort: { select: { name: true, code: true } } } },
          record: { select: { status: true } },
        },
      }),
      prisma.teachingPlanItem.findMany({
        where: {
          date: { gte: tomorrow },
          plan: { cohort: assignedCohort },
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
          plan: { cohort: assignedCohort },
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
          grade: { is: null },
          assignment: { cohort: assignedCohort },
        },
      }),
      prisma.assignment.findMany({
        where: {
          kind: "WEEKLY_TEST",
          status: "PUBLISHED",
          dueAt: { gte: today },
          cohort: assignedCohort,
        },
        orderBy: { dueAt: "asc" },
        take: 3,
        include: { cohort: { select: { name: true, code: true } } },
      }),
      prisma.projectAssessment.count({
        where: { AND: [assignedProjects, { status: { not: "REVIEWED" } }] },
      }),
      prisma.student.findMany({
        where: {
          user: { isActive: true, deletedAt: null, hubId: session.user.hubId },
          enrollments: { some: { status: "ACTIVE", cohort: assignedCohort } },
        },
        orderBy: [{ user: { lastName: "asc" } }, { id: "asc" }],
        select: {
          id: true,
          user: { select: { firstName: true, lastName: true } },
          submissions: {
            where: { assignment: { cohort: assignedCohort }, grade: { isNot: null } },
            select: { grade: { select: { score: true, maxScore: true } } },
          },
          attendance: {
            where: {
              status: { not: "EXCUSED" },
              OR: [
                { planItem: { plan: { cohort: assignedCohort } } },
                { planItemId: null, lessonRecord: { planItem: { plan: { cohort: assignedCohort } } } },
              ],
            },
            select: { status: true },
          },
          _count: { select: { interventions: { where: { openedById: session.user.id, status: { in: ["OPEN", "IN_PROGRESS"] } } } } },
        },
      }),
      prisma.submission.findMany({
        where: { status: "SUBMITTED", grade: { is: null }, assignment: { cohort: assignedCohort } },
        orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
        take: 6,
        select: {
          id: true,
          assignment: { select: { title: true } },
          student: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
        },
      }),
      prisma.projectAssessment.count({
        where: assignedProjects,
      }),
      prisma.teachingPlanItem.findMany({
        where: { topicId: { not: null }, plan: { status: "APPROVED", cohort: assignedCohort } },
        select: {
          topicId: true,
          status: true,
          record: { select: { status: true } },
          plan: { select: { cohortId: true } },
        },
      }),
    ]);

  const studentRows = roster.map((student) => {
    const registeredGrades = student.submissions.flatMap(({ grade }) => grade && grade.maxScore > 0 ? [grade] : []);
    const attended = student.attendance.filter(({ status }) => status === "PRESENT" || status === "LATE").length;
    const marks = registeredGrades.length;
    const average = marks ? Math.round(registeredGrades.reduce((total, grade) => total + grade.score / grade.maxScore, 0) * 100 / marks) : null;
    const recorded = student.attendance.length;
    const rate = recorded ? Math.round(attended * 100 / recorded) : null;
    const reasons = [
      ...(student._count.interventions ? ["Open support case"] : []),
      ...(average !== null && marks >= 2 && average < trackingThresholds.lowAverageScore ? ["Low grades"] : []),
      ...(rate !== null && recorded >= 2 && rate < trackingThresholds.lowAttendanceRate ? ["Low attendance"] : []),
    ];
    return { ...student, average, attended, recorded, rate, reasons };
  });
  const needingSupport = studentRows.filter((row) => row.reasons.length > 0);
  const attendanceTotals = studentRows.reduce((total, row) => ({
    attended: total.attended + row.attended,
    recorded: total.recorded + row.recorded,
  }), { attended: 0, recorded: 0 });
  const delivery = new Map<string, { planned: Set<string>; covered: Set<string> }>();
  for (const lesson of scheduledTopics) {
    if (!lesson.topicId) continue;
    const cohortId = lesson.plan.cohortId;
    const topics = delivery.get(cohortId) ?? { planned: new Set<string>(), covered: new Set<string>() };
    topics.planned.add(lesson.topicId);
    if ((lesson.record?.status ?? lesson.status) === "COMPLETED") topics.covered.add(lesson.topicId);
    delivery.set(cohortId, topics);
  }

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

      <StatGrid columns={3}>
        <MetricCard
          label="My students"
          value={roster.length}
          detail="Active students in your cohorts"
          icon={GraduationCap}
        />
        <MetricCard
          label="My cohorts"
          value={cohorts.length}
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
          label="Average attendance"
          value={attendanceTotals.recorded ? `${Math.round(attendanceTotals.attended * 100 / attendanceTotals.recorded)}%` : "—"}
          detail="Recorded attendance for active students"
          icon={TrendingUp}
          tone="emerald"
        />
        <MetricCard label="Projects submitted" value={projectCount} />
        <MetricCard label="Students needing support" value={needingSupport.length} tone="rose" />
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
                    <p className="mt-0.5 text-xs text-slate-600">{lessonTimeRange(lesson, INSTITUTION_TIME_ZONE)}</p>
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

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="My students’ performance" actions={<Link href="/dashboard/instructor/students" className={buttonClass({ variant: "ghost", size: "sm" })}>All students</Link>}>
          {studentRows.length ? (
            <DataTable
              caption="Performance in assigned cohorts"
              rows={[...needingSupport, ...studentRows.filter((row) => !row.reasons.length)].slice(0, 8)}
              getRowKey={(student) => student.id}
              columns={[
                { key: "student", header: "Student", cell: (student) => <Link className="font-semibold text-uhms-blue hover:underline" href={`/dashboard/students/${student.id}`}>{student.user.firstName} {student.user.lastName}</Link> },
                { key: "grade", header: "Average grade", cell: (student) => student.average === null ? "—" : `${student.average}%` },
                { key: "attendance", header: "Attendance", cell: (student) => student.rate === null ? "—" : `${student.rate}%` },
                { key: "status", header: "Follow-up", cell: (student) => student.reasons.join(", ") || "—" },
              ]}
            />
          ) : <EmptyState title="No active students" description="Students will appear here once enrolled in your cohorts." />}
        </Panel>
        <Panel title="Pending assessment queue" actions={<Link href="/dashboard/instructor/marking" className={buttonClass({ variant: "ghost", size: "sm" })}>Open marking queue</Link>}>
          {markingQueue.length ? (
            <ul className="divide-y divide-hairline">
              {markingQueue.map((submission) => (
                <li key={submission.id} className="py-2 text-sm">
                  <Link href={`/dashboard/instructor/marking?submission=${encodeURIComponent(submission.id)}`} className="font-semibold text-slate-900 hover:text-uhms-blue hover:underline">
                    {submission.assignment.title}
                  </Link>
                  <br />
                  <Link href={`/dashboard/students/${submission.student.id}`} className="text-uhms-blue hover:underline">
                    {submission.student.user.firstName} {submission.student.user.lastName}
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No assignments waiting" description="Submitted assignments appear here until graded. Project reviews are available in the marking queue." />}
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
              value={unrecorded.length === 5 ? "5+" : unrecorded.length}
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

      <Panel className="mt-6" title="Curriculum delivery" description="Topics covered out of the distinct topics scheduled in each cohort’s approved plans.">
        {delivery.size ? (
          <ul className="space-y-4">
            {cohorts.map((cohort) => {
              const topics = delivery.get(cohort.id);
              if (!topics) return null;
              return (
                <li key={cohort.id}>
                  <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                    <Link href={`/dashboard/cohorts/${cohort.id}`} className="font-semibold text-uhms-blue hover:underline">{cohort.name}</Link>
                    <span>{topics.covered.size} of {topics.planned.size} topics covered</span>
                  </div>
                  <ProgressBar value={topics.covered.size} max={topics.planned.size} label={`${cohort.name} topic coverage`} />
                </li>
              );
            })}
          </ul>
        ) : <EmptyState title="No topics scheduled" description="Link curriculum topics to approved lessons to track delivery here." />}
      </Panel>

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
