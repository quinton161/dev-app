import Link from "next/link";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { academicTrackingSummary } from "@/src/lib/academic-alerts";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
} from "@/src/components/uhms/primitives";
import MonitoringList from "@/app/dashboard/instructor/students/monitoring-list";

export const dynamic = "force-dynamic";

function startOfToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export default async function AcademicTrackingPage({
  searchParams,
}: {
  searchParams: Promise<{ cohort?: string; instructor?: string }>;
}) {
  const session = await requireRole([
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.ACADEMIC_COORDINATOR,
  ]);
  const hubFilter = await activeHubFilter(session);
  const filters = await searchParams;

  const [cohorts, instructors] = await Promise.all([
    prisma.cohort.findMany({
      where: hubFilter,
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true },
    }),
    prisma.instructor.findMany({
      where: { user: hubFilter },
      orderBy: { user: { lastName: "asc" } },
      select: {
        id: true,
        user: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  const selectedCohort = filters.cohort
    ? cohorts.find((cohort) => cohort.id === filters.cohort)
    : null;
  const selectedInstructor = filters.instructor
    ? instructors.find((instructor) => instructor.id === filters.instructor)
    : null;

  const cohortFilter = selectedCohort
    ? { ...hubFilter, id: selectedCohort.id }
    : selectedInstructor
      ? { ...hubFilter, instructorId: selectedInstructor.id }
      : hubFilter;

  const cohortIds = (
    await prisma.cohort.findMany({
      where: cohortFilter,
      select: { id: true },
    })
  ).map((cohort) => cohort.id);

  const today = startOfToday();
  const weekAhead = new Date(today.getTime() + 7 * 86_400_000);

  const [tracking, markingQueue, projectsAwaiting, upcomingTests, unrecordedLessons, topicCoverage, auditEntries] =
    await Promise.all([
      academicTrackingSummary(cohortIds),
      prisma.submission.count({
        where: {
          status: "SUBMITTED",
          assignment: { cohortId: { in: cohortIds } },
        },
      }),
      prisma.projectAssessment.count({
        where: {
          status: { not: "REVIEWED" },
          student: { enrollments: { some: { cohortId: { in: cohortIds } } } },
        },
      }),
      prisma.assignment.count({
        where: {
          kind: "WEEKLY_TEST",
          status: "PUBLISHED",
          dueAt: { gte: today, lte: weekAhead },
          cohortId: { in: cohortIds },
        },
      }),
      prisma.teachingPlanItem.count({
        where: {
          date: { lt: today },
          record: { is: null },
          plan: { cohortId: { in: cohortIds } },
        },
      }),
      prisma.curriculumTopic.count({
        where: { archivedAt: null, module: { curriculum: hubFilter } },
      }),
      prisma.auditLog.findMany({
        where: { actor: hubFilter },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          action: true,
          summary: true,
          actorLabel: true,
          createdAt: true,
        },
      }),
    ]);

  const deliveredTopics = await prisma.teachingPlanItem.findMany({
    where: {
      topicId: { not: null },
      record: { status: "COMPLETED" },
      plan: { cohortId: { in: cohortIds } },
    },
    distinct: ["topicId"],
    select: { topicId: true },
  });

  const completion =
    topicCoverage === 0
      ? null
      : Math.round((deliveredTopics.length / topicCoverage) * 100);

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Academic tracking"
        title="Academic overview"
        description="Live position of the whole academic programme: who needs support, what is waiting to be marked, and which teaching activity is outstanding."
        actions={
          <Link
            href="/dashboard/notifications"
            className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed px-4 py-2 text-sm"
          >
            Open notifications
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2 glass-panel glass-sheen rounded-3xl p-3">
        <span className="text-xs font-semibold tracking-[0.12em] text-slate-500 uppercase">
          Filter
        </span>
        <Link
          href="/dashboard/admin/tracking"
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            !selectedCohort && !selectedInstructor
              ? "bg-uhms-blue text-white"
              : "bg-white/45 text-slate-600 hover:bg-white/80 hover:text-slate-900"
          }`}
        >
          Everything
        </Link>
        {cohorts.map((cohort) => (
          <Link
            key={cohort.id}
            href={`/dashboard/admin/tracking?cohort=${cohort.id}`}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              selectedCohort?.id === cohort.id
                ? "bg-uhms-blue text-white"
                : "bg-white/45 text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            {cohort.code}
          </Link>
        ))}
        <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
        {instructors.map((instructor) => (
          <Link
            key={instructor.id}
            href={`/dashboard/admin/tracking?instructor=${instructor.id}`}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              selectedInstructor?.id === instructor.id
                ? "bg-uhms-blue text-white"
                : "bg-white/45 text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            {instructor.user.firstName} {instructor.user.lastName}
          </Link>
        ))}
      </div>

      <StatGrid columns={4}>
        <MetricCard
          label="Active students"
          value={tracking.students}
          detail={selectedCohort?.code ?? selectedInstructor?.user.lastName ?? "Whole programme"}
        />
        <MetricCard
          label="Students needing support"
          value={
            tracking.fallingBehind +
            tracking.lowScores +
            tracking.attendanceConcerns
          }
          detail="Falling behind, low scores or attendance"
          tone="rose"
        />
        <MetricCard
          label="Assignments awaiting marking"
          value={markingQueue}
          detail="Submitted, not yet graded"
          tone="amber"
        />
        <MetricCard
          label="Projects awaiting assessment"
          value={projectsAwaiting}
          detail="GitHub submissions not yet approved"
          tone="amber"
        />
      </StatGrid>

      <div className="mt-4">
        <StatGrid columns={4}>
          <MetricCard
            label="Friday tests this week"
            value={upcomingTests}
            detail="Published weekly tests due in 7 days"
          />
          <MetricCard
            label="Incomplete teaching reports"
            value={unrecordedLessons}
            detail="Past lessons without a delivery record"
            tone={unrecordedLessons > 0 ? "amber" : "emerald"}
          />
          <MetricCard
            label="Curriculum topics"
            value={topicCoverage}
            detail={
              completion === null
                ? "No curriculum content"
                : `${completion}% delivered in recorded lessons`
            }
          />
          <MetricCard
            label="On track"
            value={tracking.onTrack}
            detail="Students with no current flags"
            tone="emerald"
          />
        </StatGrid>
      </div>

      <div className="mt-6">
        <MonitoringList rows={tracking.rows} />
      </div>

      <div className="mt-6">
        <Panel
          title="Administrative audit trail"
          description="Account, curriculum and record changes made by staff."
        >
          {auditEntries.length === 0 ? (
            <p className="text-sm text-slate-600">
              No administrative actions recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-white/50">
              {auditEntries.map((entry) => (
                <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm text-slate-800">{entry.summary}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {entry.actorLabel} ·{" "}
                    {entry.createdAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    · {entry.action}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </PageFrame>
  );
}
