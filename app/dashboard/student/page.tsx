import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  ListChecks,
  TrendingUp,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import {
  activeCohortIds,
  curriculumTopicIds,
  getStudentProfile,
} from "@/src/lib/student-portal";
import {
  INSTITUTION_TIME_ZONE,
  formatTimeInZone,
  minutesToLabel,
} from "@/src/lib/time-zone";
import {
  CHECK_IN_OPENS_MINUTES_BEFORE,
  DEFAULT_LESSON_START_MINUTES,
  checkInPhaseAt,
  dedupeOverlappingPlans,
  lessonCheckInWindow,
  lessonTimeRange,
} from "@/src/lib/lesson-schedule";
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
import LessonCheckIn, {
  type LessonCheckInState,
} from "./lesson-check-in";

export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

const lessonPlanSelect = {
  select: {
    id: true,
    approvedAt: true,
    cohort: { select: { id: true, name: true, code: true } },
  },
} as const;

function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

function formatDate(date: Date) {
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function percentage(score: number, max: number) {
  return Math.round((score / Math.max(1, max)) * 100);
}

export default async function StudentDashboardPage() {
  const session = await requireRole([UserRole.STUDENT]);
  const profile = await getStudentProfile(session.user.id);

  if (!profile) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="My learning" title="Student dashboard" />
        <EmptyState
          icon={BookOpen}
          title="No student profile"
          description="Your account has no student record yet. Ask an administrator to link your enrollment before your learning space can load."
        />
      </PageFrame>
    );
  }

  const firstName = profile.user.firstName;
  const cohortIds = activeCohortIds(profile);
  const topicIds = curriculumTopicIds(profile);
  const today = utcDay();
  const tomorrow = new Date(today.getTime() + DAY_MS);

  const [
    todayLessons,
    upcoming,
    assignments,
    recentMarks,
    allMarks,
    attendance,
    achievements,
    achievementCount,
    projects,
    delivered,
  ] = await Promise.all([
    prisma.teachingPlanItem.findMany({
      where: {
        date: { gte: today, lt: tomorrow },
        plan: { cohortId: { in: cohortIds }, status: "APPROVED" },
      },
      orderBy: { title: "asc" },
      include: {
        plan: lessonPlanSelect,
        attendance: {
          where: { studentId: profile.id },
          select: { status: true, checkedInAt: true },
        },
      },
    }),
    prisma.teachingPlanItem.findMany({
      where: {
        date: { gte: tomorrow },
        plan: { cohortId: { in: cohortIds }, status: "APPROVED" },
      },
      orderBy: [{ date: "asc" }, { title: "asc" }],
      take: 12,
      include: { plan: lessonPlanSelect },
    }),
    prisma.assignment.findMany({
      where: { status: "PUBLISHED", cohortId: { in: cohortIds } },
      orderBy: { dueAt: "asc" },
      include: {
        cohort: { select: { name: true, code: true } },
        module: { select: { number: true, title: true } },
        submissions: {
          where: { studentId: profile.id },
          select: {
            id: true,
            submittedAt: true,
            status: true,
            grade: { select: { score: true, maxScore: true } },
          },
        },
      },
    }),
    prisma.grade.findMany({
      where: { submission: { studentId: profile.id } },
      orderBy: { gradedAt: "desc" },
      take: 4,
      include: {
        submission: {
          select: {
            assignment: {
              select: {
                title: true,
                kind: true,
                cohort: { select: { name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.submission.findMany({
      where: { studentId: profile.id, grade: { isNot: null } },
      select: { grade: { select: { score: true, maxScore: true } } },
    }),
    prisma.attendance.findMany({
      where: { studentId: profile.id },
      select: { status: true },
    }),
    prisma.achievement.findMany({
      where: { studentId: profile.id },
      orderBy: { awardedAt: "desc" },
      take: 4,
      include: {
        awardedBy: { select: { firstName: true, lastName: true } },
      },
    }),
    prisma.achievement.count({ where: { studentId: profile.id } }),
    prisma.projectAssessment.findMany({
      where: { studentId: profile.id },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        repoUrl: true,
        status: true,
        instructorScore: true,
        reviewedAt: true,
        createdAt: true,
      },
    }),
    topicIds.length === 0
      ? Promise.resolve([])
      : prisma.teachingPlanItem.findMany({
          where: {
            topicId: { in: topicIds },
            plan: { cohortId: { in: cohortIds }, status: "APPROVED" },
          },
          select: { topicId: true, status: true },
        }),
  ]);

  const scores = allMarks
    .map((mark) => mark.grade)
    .filter((grade): grade is { score: number; maxScore: number } => grade !== null);
  const average =
    scores.length === 0
      ? null
      : Math.round(
          (scores.reduce(
            (sum, grade) => sum + grade.score / Math.max(1, grade.maxScore),
            0,
          ) /
            scores.length) *
            100,
        );

  const attended = attendance.filter(
    (entry) => entry.status === "PRESENT" || entry.status === "LATE",
  ).length;
  const attendanceRate =
    attendance.length === 0
      ? null
      : Math.round((attended / attendance.length) * 100);

  const coveredTopicIds = new Set(
    delivered
      .filter((item) => item.status === "COMPLETED" && item.topicId)
      .map((item) => item.topicId as string),
  );

  const modules = profile.specialisation?.modules ?? [];
  const moduleProgress = modules.map((module) => {
    const covered = module.topics.filter((topic) =>
      coveredTopicIds.has(topic.id),
    ).length;
    return {
      id: module.id,
      number: module.number,
      title: module.title,
      total: module.topics.length,
      covered,
      percent:
        module.topics.length === 0
          ? 0
          : Math.round((covered / module.topics.length) * 100),
    };
  });
  const currentModule =
    moduleProgress.find((module) => module.percent < 100) ??
    moduleProgress[moduleProgress.length - 1] ??
    null;
  const modulesCompleted = moduleProgress.filter((module) => module.total > 0 && module.covered === module.total).length;
  const reviewedProjects = projects.filter((project) => project.reviewedAt !== null).length;
  const learningProgress = topicIds.length ? Math.round(coveredTopicIds.size * 100 / topicIds.length) : null;

  const displayZone = profile.user.timeZone || INSTITUTION_TIME_ZONE;
  const todaySchedule = dedupeOverlappingPlans(todayLessons);
  const upcomingSchedule = dedupeOverlappingPlans(upcoming).slice(0, 5);

  const pendingAssignments = assignments.filter(
    (assignment) => assignment.submissions.length === 0,
  );
  const overdue = pendingAssignments.filter(
    (assignment) => assignment.dueAt.getTime() < today.getTime(),
  );
  const fridayTest = assignments.find(
    (assignment) =>
      assignment.kind === "WEEKLY_TEST" &&
      assignment.dueAt.getTime() >= today.getTime(),
  );

  const latestProject = projects.find(
    (project) => project.reviewedAt !== null,
  );

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My learning"
        title={`Welcome back, ${firstName}`}
        description={
          profile.enrollments.length === 0
            ? "You are not enrolled in an active cohort yet. Your learning activity will appear here once an administrator enrolls you."
            : `${profile.specialisation?.name ?? "Crash course"} · ${profile.enrollments
                .map((entry) => entry.cohort.name)
                .join(", ")}`
        }
        actions={
          <>
            <Link
              href="/dashboard/student/assignments"
              className={buttonClass({ variant: "primary" })}
            >
              <ListChecks size={16} aria-hidden="true" />
              My work
            </Link>
            <Link
              href="/dashboard/calendar"
              className={buttonClass({ variant: "secondary" })}
            >
              <CalendarDays size={16} aria-hidden="true" />
              Calendar
            </Link>
          </>
        }
      />

      {currentModule && learningProgress !== null ? (
        <Panel
          className="mb-6"
          title="Continue learning"
          description={`Module ${currentModule.number} · ${currentModule.title}`}
          actions={<Link href="/dashboard/student/progress" className={buttonClass({ variant: "secondary", size: "sm" })}>View learning roadmap</Link>}
        >
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span>Specialisation topics covered</span>
            <span className="font-semibold">{learningProgress}%</span>
          </div>
          <ProgressBar value={learningProgress} label="Specialisation topics covered" />
        </Panel>
      ) : null}

      <StatGrid columns={3}>
        <MetricCard
          label="Average score"
          value={average === null ? "—" : `${average}%`}
          detail={`${scores.length} graded assessment${scores.length === 1 ? "" : "s"}`}
          icon={TrendingUp}
          tone="emerald"
        />
        <MetricCard
          label="Attendance"
          value={attendanceRate === null ? "—" : `${attendanceRate}%`}
          detail={`${attended} of ${attendance.length} recorded lessons`}
          icon={CheckCircle2}
        />
        <MetricCard
          label="Work to hand in"
          value={pendingAssignments.length}
          detail={
            overdue.length > 0
              ? `${overdue.length} past the deadline`
              : "All caught up on deadlines"
          }
          icon={ClipboardCheck}
          tone={overdue.length > 0 ? "rose" : "amber"}
        />
        <MetricCard
          label="Achievements"
          value={achievementCount}
          detail="Milestones recorded by your instructor"
          icon={Award}
          tone="amber"
        />
        <MetricCard label="Projects reviewed" value={reviewedProjects} detail={`${projects.length} submitted`} icon={Code2} />
        <MetricCard label="Modules covered" value={modules.length ? `${modulesCompleted}/${modules.length}` : "—"} detail="In your specialisation" icon={BookOpen} />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Panel
          title="Today's learning"
          description={`${formatDate(today)} · lessons start at ${minutesToLabel(
            DEFAULT_LESSON_START_MINUTES,
          )} · check in from ${CHECK_IN_OPENS_MINUTES_BEFORE} minutes before`}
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
          {todaySchedule.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No lesson scheduled today"
              description={
                upcomingSchedule.length > 0
                  ? `Your next lesson is ${upcomingSchedule[0].title} on ${formatDate(upcomingSchedule[0].date)}.`
                  : "Your timetable is clear. Use the time to review your curriculum and pending work."
              }
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {todaySchedule.map((lesson) => {
                const checkIn = lesson.attendance.find(
                  (entry) => entry.checkedInAt !== null,
                );
                const checkInWindow = lessonCheckInWindow(
                  lesson,
                  lesson.timeZone || INSTITUTION_TIME_ZONE,
                );
                const phase = checkIn
                  ? "CHECKED_IN"
                  : checkInWindow
                    ? checkInPhaseAt(new Date(), checkInWindow)
                    : "CLOSED";
                const checkInState: LessonCheckInState =
                  phase === "NOT_OPEN" || phase === "CLOSED"
                    ? phase
                    : phase === "CHECKED_IN"
                      ? "CHECKED_IN"
                      : "OPEN";
                const checkInHint = checkIn
                  ? ""
                  : !checkInWindow
                    ? "This lesson has no check-in window yet."
                    : phase === "NOT_OPEN"
                      ? `Opens at ${formatTimeInZone(checkInWindow.opensAt, displayZone)}.`
                      : phase === "CLOSED"
                        ? "Ask your instructor to record your attendance."
                        : `Closes at ${formatTimeInZone(checkInWindow.closesAt, displayZone)}.`;

                return (
                  <li key={lesson.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {lesson.title}
                      </h3>
                      <span className="rounded-full bg-uhms-blue-soft px-2 py-0.5 text-[11px] font-semibold text-uhms-blue">
                        {lesson.plan.cohort.code}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {lesson.plan.cohort.name} · {lessonTimeRange(lesson, displayZone)}
                    </p>
                    {lesson.objectives.length > 0 ? (
                      <ul className="mt-2 space-y-1">
                        {lesson.objectives.slice(0, 4).map((objective) => (
                          <li
                            key={objective}
                            className="flex gap-2 text-sm leading-6 text-slate-600"
                          >
                            <span
                              aria-hidden="true"
                              className="mt-2 h-1 w-1 shrink-0 rounded-full bg-uhms-blue"
                            />
                            {objective}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <LessonCheckIn
                      planItemId={lesson.id}
                      state={checkInState}
                      hint={checkInHint}
                      checkedInLabel={
                        checkIn?.checkedInAt
                          ? `at ${formatTimeInZone(checkIn.checkedInAt, displayZone)}`
                          : undefined
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Current module"
          description={
            profile.specialisation
              ? `${profile.specialisation.name} · ${profile.specialisation.code}`
              : "Your specialisation is not assigned yet"
          }
        >
          {currentModule ? (
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">
                  Module {currentModule.number}: {currentModule.title}
                </p>
                <span className="shrink-0 text-sm font-semibold text-uhms-blue tabular-nums">
                  {currentModule.percent}%
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={currentModule.percent}
                  label={`Module ${currentModule.number} progress`}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {currentModule.covered} of {currentModule.total} topics delivered
              </p>
              <ul className="mt-4 space-y-2">
                {moduleProgress.slice(0, 4).map((module) => (
                  <li key={module.id} className="flex items-center gap-3 text-sm">
                    <span
                      aria-hidden="true"
                      className={
                        module.percent === 100
                          ? "h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                          : "h-2 w-2 shrink-0 rounded-full bg-slate-300"
                      }
                    />
                    <span className="min-w-0 flex-1 truncate text-slate-700">
                      {module.number}. {module.title}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {module.percent}%
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/dashboard/curriculum"
                className={buttonClass({
                  variant: "secondary",
                  size: "sm",
                  className: "mt-4",
                })}
              >
                <BookOpen size={14} aria-hidden="true" />
                Open curriculum
              </Link>
            </div>
          ) : (
            <EmptyState
              icon={BookOpen}
              title={
                profile.specialisation
                  ? "No curriculum modules yet"
                  : "No curriculum assigned"
              }
              description={
                profile.specialisation
                  ? "Your specialisation has no modules and topics yet. Your lessons and learning objectives still appear on the calendar."
                  : "Once your specialisation is set, your module progress appears here."
              }
            />
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel
          title="Upcoming lessons"
          description="Your next scheduled sessions."
          actions={
            <Link
              href="/dashboard/calendar"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Full calendar
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {upcomingSchedule.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="Nothing upcoming"
              description="New lessons appear here as soon as your instructor schedules them."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {upcomingSchedule.map((lesson) => (
                <li
                  key={lesson.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-uhms-blue-soft px-2 py-1.5 text-uhms-blue">
                    <span className="text-[10px] font-semibold tracking-wide uppercase">
                      {lesson.date.toLocaleDateString("en-GB", {
                        weekday: "short",
                        timeZone: "UTC",
                      })}
                    </span>
                    <span className="text-base leading-tight font-bold">
                      {lesson.date.getUTCDate()}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {lesson.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {lesson.plan.cohort.name} · {lessonTimeRange(lesson, displayZone)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Work to hand in"
          description="Published assessments without a submission from you."
          actions={
            <Link
              href="/dashboard/student/assignments"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              All work
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {pendingAssignments.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Everything handed in"
              description="You have submitted every assessment currently open to you."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {pendingAssignments.slice(0, 5).map((assignment) => {
                const isOverdue =
                  assignment.dueAt.getTime() < today.getTime();
                return (
                  <li
                    key={assignment.id}
                    className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {assignment.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {assignment.kind === "WEEKLY_TEST"
                          ? "Friday test"
                          : assignment.kind === "PROJECT"
                            ? "Project"
                            : "Assignment"}{" "}
                        · due {formatDate(assignment.dueAt)}
                      </p>
                    </div>
                    <span className="ml-auto shrink-0">
                      <StatusBadge status={isOverdue ? "OVERDUE" : "PENDING"} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.05fr_1fr]">
        <Panel
          title="Friday assessment"
          description="Weekly tests are always scheduled for a Friday."
          actions={
            <Link
              href="/dashboard/student/assignments"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Prepare
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {fridayTest ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <ListChecks
                  size={18}
                  className="text-amber-700"
                  aria-hidden="true"
                />
                <p className="font-semibold text-amber-950">
                  {fridayTest.title}
                </p>
                <span className="ml-auto rounded-full bg-white/60 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-500/25 ring-inset backdrop-blur-md">
                  {formatDate(fridayTest.dueAt)}
                </span>
              </div>
              <p className="mt-2 text-sm text-amber-900/80">
                {fridayTest.module
                  ? `Module ${fridayTest.module.number}: ${fridayTest.module.title} · `
                  : ""}
                {fridayTest.cohort.name}
              </p>
              <Link
                href="/dashboard/student/assignments"
                className={buttonClass({
                  variant: "primary",
                  size: "sm",
                  className: "mt-3",
                })}
              >
                Open assessment
              </Link>
            </div>
          ) : (
            <EmptyState
              icon={ListChecks}
              title="No test scheduled yet"
              description="Your next Friday weekly test will appear here when it is published."
            />
          )}
        </Panel>

        <Panel
          title="Latest results"
          description="Your most recent marks and feedback."
          actions={
            <Link
              href="/dashboard/student/results"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              All results
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {recentMarks.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No results yet"
              description="Marks appear here as soon as your instructor grades your work."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {recentMarks.map((mark) => (
                <li key={mark.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {mark.submission.assignment.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {mark.submission.assignment.cohort.name} ·{" "}
                        {formatDate(mark.gradedAt)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                      {mark.score}/{mark.maxScore} ·{" "}
                      {percentage(mark.score, mark.maxScore)}%
                    </span>
                  </div>
                  {mark.feedback ? (
                    <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">
                      {mark.feedback}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel
          title="Achievements"
          description="Milestones recognised by your instructors."
          actions={
            <Link
              href="/dashboard/student/progress#achievements"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Progress
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {achievements.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No achievements yet"
              description="Keep submitting work and attending lessons — achievements are recorded as you progress."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {achievements.map((achievement) => (
                <li
                  key={achievement.id}
                  className="flex gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"
                  >
                    <Award size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {achievement.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDate(achievement.awardedAt)} ·{" "}
                      {achievement.awardedBy.firstName}{" "}
                      {achievement.awardedBy.lastName}
                    </p>
                    {achievement.description ? (
                      <p className="mt-1 text-sm text-slate-600">
                        {achievement.description}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Project feedback"
          description="GitHub project reviews and final instructor scores."
          actions={
            <Link
              href="/dashboard/student/projects"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              My projects
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        >
          {projects.length === 0 ? (
            <EmptyState
              icon={Code2}
              title="No project submitted"
              description="Submit a GitHub repository from the projects page to request instructor feedback."
            />
          ) : latestProject ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="text-sm font-semibold text-emerald-950">
                Project reviewed
              </p>
              <p className="mt-1 text-xs break-all text-emerald-900/80">
                {latestProject.repoUrl}
              </p>
              <p className="mt-2 text-sm text-emerald-900">
                {latestProject.instructorScore !== null
                  ? `Final instructor score: ${latestProject.instructorScore}/100`
                  : "Your instructor has reviewed the project."}
              </p>
              <Link
                href="/dashboard/student/projects"
                className={buttonClass({
                  variant: "secondary",
                  size: "sm",
                  className: "mt-3",
                })}
              >
                Read feedback
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-white/50">
              {projects.map((project) => (
                <li
                  key={project.id}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {project.repoUrl}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Submitted {formatDate(project.createdAt)}
                    </p>
                  </div>
                  <span className="ml-auto shrink-0">
                    <StatusBadge status={project.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title="My cohorts"
        description="Cohorts you are actively enrolled in."
      >
        {profile.enrollments.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No active cohort"
            description="Ask an administrator to enroll you in a cohort to unlock lessons and assessments."
          />
        ) : (
          <DataTable
            caption="My cohorts"
            rows={profile.enrollments}
            getRowKey={(enrollment) => enrollment.id}
            columns={[
              {
                key: "cohort",
                header: "Cohort",
                cell: (enrollment) => (
                  <div>
                    <p className="font-semibold text-slate-900">
                      {enrollment.cohort.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {enrollment.cohort.code}
                    </p>
                  </div>
                ),
              },
              {
                key: "instructor",
                header: "Instructor",
                cell: (enrollment) =>
                  enrollment.cohort.instructor
                    ? `${enrollment.cohort.instructor.user.firstName} ${enrollment.cohort.instructor.user.lastName}`
                    : "Not assigned",
              },
              {
                key: "dates",
                header: "Dates",
                cell: (enrollment) => (
                  <span className="whitespace-nowrap text-slate-600">
                    {formatDate(enrollment.cohort.startDate)}
                    {enrollment.cohort.endDate
                      ? ` – ${formatDate(enrollment.cohort.endDate)}`
                      : ""}
                  </span>
                ),
              },
              {
                key: "status",
                header: "Status",
                align: "right",
                cell: (enrollment) => (
                  <StatusBadge status={enrollment.cohort.status} />
                ),
              },
            ]}
          />
        )}
      </Panel>
    </PageFrame>
  );
}
