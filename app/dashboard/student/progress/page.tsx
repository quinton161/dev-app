import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChartColumn,
  ClipboardCheck,
  Clock,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { curriculumTopicIds, getStudentProfile } from "@/src/lib/student-portal";
import {
  buttonClass,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  ProgressBar,
  StatGrid,
} from "@/src/components/uhms/primitives";

export const dynamic = "force-dynamic";

function formatDate(value: Date) {
  return value.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function StudentProgressPage() {
  const session = await requireRole([UserRole.STUDENT]);
  const profile = await getStudentProfile(session.user.id);

  if (!profile) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="My progress" title="Progress & achievements" />
        <EmptyState
          title="No student profile"
          description="Ask an administrator to link your student record before progress can load."
        />
      </PageFrame>
    );
  }

  const cohortIds = profile.enrollments.map((entry) => entry.cohort.id);
  const topicIds = curriculumTopicIds(profile);

  const [submissions, attendance, achievements, projects, delivered] =
    await Promise.all([
      prisma.submission.findMany({
        where: { studentId: profile.id },
        orderBy: { submittedAt: "desc" },
        select: {
          id: true,
          submittedAt: true,
          status: true,
          grade: { select: { score: true, maxScore: true } },
          assignment: {
            select: {
              title: true,
              kind: true,
              dueAt: true,
              cohort: { select: { code: true } },
            },
          },
        },
      }),
      prisma.attendance.findMany({
        where: { studentId: profile.id },
        select: { status: true },
      }),
      prisma.achievement.findMany({
        where: { studentId: profile.id },
        orderBy: { awardedAt: "desc" },
        include: {
          awardedBy: { select: { firstName: true, lastName: true } },
        },
      }),
      prisma.projectAssessment.findMany({
        where: { studentId: profile.id },
        select: {
          id: true,
          repoUrl: true,
          status: true,
          instructorScore: true,
          reviewedAt: true,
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

  const graded = submissions
    .map((submission) => submission.grade)
    .filter((grade): grade is { score: number; maxScore: number } => grade !== null);
  const average =
    graded.length === 0
      ? null
      : Math.round(
          (graded.reduce(
            (sum, grade) => sum + grade.score / Math.max(1, grade.maxScore),
            0,
          ) /
            graded.length) *
            100,
        );

  const onTime = submissions.filter(
    (submission) => submission.submittedAt.getTime() <= submission.assignment.dueAt.getTime(),
  ).length;
  const onTimeRate =
    submissions.length === 0
      ? null
      : Math.round((onTime / submissions.length) * 100);

  const attendanceCounts = {
    PRESENT: attendance.filter((entry) => entry.status === "PRESENT").length,
    LATE: attendance.filter((entry) => entry.status === "LATE").length,
    ABSENT: attendance.filter((entry) => entry.status === "ABSENT").length,
    EXCUSED: attendance.filter((entry) => entry.status === "EXCUSED").length,
  };
  const attended = attendanceCounts.PRESENT + attendanceCounts.LATE;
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
      description: module.description,
      total: module.topics.length,
      covered,
      percent:
        module.topics.length === 0
          ? 0
          : Math.round((covered / module.topics.length) * 100),
    };
  });
  const topicsCovered = moduleProgress.reduce(
    (sum, module) => sum + module.covered,
    0,
  );
  const topicsTotal = moduleProgress.reduce(
    (sum, module) => sum + module.total,
    0,
  );

  const reviewedProjects = projects.filter(
    (project) => project.reviewedAt !== null,
  );

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My progress"
        title="Progress & achievements"
        description="How much of your curriculum has been delivered, your attendance and punctuality, and every milestone recorded for you."
        actions={
          <Link
            href="/dashboard/student/results"
            className={buttonClass({ variant: "secondary" })}
          >
            View results
          </Link>
        }
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Average score"
          value={average === null ? "—" : `${average}%`}
          detail={`${graded.length} graded assessment${graded.length === 1 ? "" : "s"}`}
          icon={ChartColumn}
          tone="emerald"
        />
        <MetricCard
          label="Attendance"
          value={attendanceRate === null ? "—" : `${attendanceRate}%`}
          detail={`${attended} of ${attendance.length} recorded lessons`}
          icon={CheckCircle2}
        />
        <MetricCard
          label="Handed in on time"
          value={onTimeRate === null ? "—" : `${onTimeRate}%`}
          detail={`${onTime} of ${submissions.length} submissions`}
          icon={Clock}
          tone={onTimeRate !== null && onTimeRate < 70 ? "amber" : "emerald"}
        />
        <MetricCard
          label="Topics delivered"
          value={topicsTotal === 0 ? "—" : `${topicsCovered}/${topicsTotal}`}
          detail="Across your specialisation modules"
          icon={BookOpen}
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Panel
          title="Curriculum coverage"
          description={
            profile.specialisation
              ? `${profile.specialisation.name} · delivered topics`
              : "Your specialisation is not assigned yet"
          }
          actions={
            <Link
              href="/dashboard/curriculum"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              Curriculum
            </Link>
          }
        >
          {moduleProgress.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No modules to track"
              description="Your curriculum modules and topics appear here once a specialisation is assigned."
            />
          ) : (
            <ul className="space-y-4">
              {moduleProgress.map((module) => (
                <li key={module.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-950">
                      Module {module.number}: {module.title}
                    </p>
                    <span className="shrink-0 text-xs font-semibold text-slate-600 tabular-nums">
                      {module.covered}/{module.total}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar
                      value={module.percent}
                      label={`Module ${module.number} coverage`}
                      tone={module.percent === 100 ? "emerald" : "blue"}
                    />
                  </div>
                  {module.description ? (
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                      {module.description}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Attendance record"
          description="Every lesson recorded for your cohorts by your instructor."
        >
          {attendance.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No attendance recorded"
              description="Attendance appears once your instructor records completed lessons."
            />
          ) : (
            <>
              <div className="mb-2 flex items-baseline justify-between">
                <p className="text-sm text-slate-600">Overall attendance</p>
                <p className="text-lg font-bold text-slate-950 tabular-nums">
                  {attendanceRate}%
                </p>
              </div>
              <ProgressBar
                value={attendanceRate ?? 0}
                label="Overall attendance"
                tone={
                  attendanceRate !== null && attendanceRate >= 75
                    ? "emerald"
                    : "amber"
                }
              />
              <dl className="mt-5 grid grid-cols-2 gap-3">
                {(
                  [
                    ["Present", attendanceCounts.PRESENT, "emerald"],
                    ["Late", attendanceCounts.LATE, "amber"],
                    ["Absent", attendanceCounts.ABSENT, "rose"],
                    ["Excused", attendanceCounts.EXCUSED, "slate"],
                  ] as const
                ).map(([label, value, tone]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-hairline bg-slate-50/70 px-3 py-2.5"
                  >
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd
                      className={
                        tone === "emerald"
                          ? "mt-0.5 text-xl font-bold text-emerald-700 tabular-nums"
                          : tone === "amber"
                            ? "mt-0.5 text-xl font-bold text-amber-700 tabular-nums"
                            : tone === "rose"
                              ? "mt-0.5 text-xl font-bold text-rose-700 tabular-nums"
                              : "mt-0.5 text-xl font-bold text-slate-700 tabular-nums"
                      }
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel
          id="achievements"
          className="scroll-mt-24"
          title="Achievements"
          description="Milestones recognised by your instructors."
        >
          {achievements.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No achievements yet"
              description="Keep attending, submitting work and completing projects — instructors record milestones as you progress."
            />
          ) : (
            <ol className="relative space-y-4 border-l border-hairline pl-5">
              {achievements.map((achievement) => (
                <li key={achievement.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute top-1 -left-[1.85rem] flex h-5 w-5 items-center justify-center rounded-full bg-amber-50 text-amber-700 ring-4 ring-surface"
                  >
                    <Award size={11} />
                  </span>
                  <p className="text-sm font-semibold text-slate-950">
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
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel
          title="Project journey"
          description="Repositories you have submitted and their review status."
          actions={
            <Link
              href="/dashboard/student/projects"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              My projects
            </Link>
          }
        >
          {projects.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No projects submitted"
              description="Submit a GitHub repository from your projects page for review."
            />
          ) : (
            <ul className="divide-y divide-hairline">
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
                      {project.reviewedAt
                        ? `Reviewed ${formatDate(project.reviewedAt)}`
                        : "Awaiting instructor review"}
                    </p>
                  </div>
                  <span className="ml-auto shrink-0 text-sm font-semibold text-slate-950 tabular-nums">
                    {project.instructorScore !== null
                      ? `${project.instructorScore}/100`
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {reviewedProjects.length > 0 ? (
            <p className="mt-4 border-t border-hairline pt-3 text-xs text-slate-500">
              {reviewedProjects.length} project
              {reviewedProjects.length === 1 ? "" : "s"} reviewed with final
              instructor feedback.
            </p>
          ) : null}
        </Panel>
      </div>
    </PageFrame>
  );
}
