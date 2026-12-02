import Link from "next/link";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import { academicTrackingSummary } from "@/src/lib/academic-alerts";
import {
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
} from "@/src/components/uhms/primitives";
import AchievementForm from "./achievement-form";
import MonitoringList from "./monitoring-list";

export const dynamic = "force-dynamic";

export default async function InstructorStudentsPage() {
  const session = await requireRole([UserRole.INSTRUCTOR]);
  const hubFilter = await activeHubFilter(session);
  const instructor = await prisma.instructor.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (!instructor) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="Student management" title="My students" />
        <EmptyState
          title="No instructor profile"
          description="Ask an administrator to link your teaching record first."
        />
      </PageFrame>
    );
  }

  const cohorts = await prisma.cohort.findMany({
    where: { ...hubFilter, instructorId: instructor.id },
    select: { id: true },
  });

  const [tracking, achievements] = await Promise.all([
    academicTrackingSummary(cohorts.map((cohort) => cohort.id)),
    prisma.achievement.findMany({
      where: {
        student: {
          enrollments: {
            some: {
              cohort: { ...hubFilter, instructorId: instructor.id },
            },
          },
        },
      },
      orderBy: { awardedAt: "desc" },
      take: 10,
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        awardedBy: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Student monitoring"
        title="My students"
        description="Every student in your cohorts with their current module, outstanding work, latest result, attendance and academic standing. Open a folder for the complete record."
        actions={
          <>
            <Link
              href="/dashboard/instructor/marking"
              className="press sheen-hover rounded-2xl border border-blue-300/50 bg-[linear-gradient(135deg,#3b76ff_0%,#1d4ed8_55%,#1636a0_100%)] font-semibold text-white shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:brightness-[1.06] disabled:cursor-not-allowed px-4 py-2 text-sm"
            >
              Marking queue
            </Link>
            <Link
              href="/dashboard/instructor/marking?tab=projects"
              className="press rounded-2xl border border-white/80 bg-white/60 font-semibold text-slate-700 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.6)] backdrop-blur-md transition hover:bg-white/85 disabled:cursor-not-allowed px-4 py-2 text-sm"
            >
              Projects awaiting review
            </Link>
          </>
        }
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Students"
          value={tracking.students}
          detail="In your cohorts"
        />
        <MetricCard
          label="Need support"
          value={
            tracking.fallingBehind +
            tracking.lowScores +
            tracking.attendanceConcerns
          }
          detail="Falling behind, low scores or attendance"
          tone="rose"
        />
        <MetricCard
          label="Work awaiting assessment"
          value={tracking.needsAssessment}
          detail="Submissions and projects to review"
          tone="amber"
        />
        <MetricCard
          label="Progressing normally"
          value={tracking.onTrack}
          detail="No current academic flags"
          tone="emerald"
        />
      </StatGrid>

      <div className="mt-6">
        <MonitoringList rows={tracking.rows} />
      </div>

      <div id="achievements" className="mt-6 scroll-mt-24">
        <Panel
          title="Achievements"
          description="Recognise student milestones. Students see these in their own folder and dashboard."
          actions={
            <AchievementForm
              students={tracking.rows.map((row) => ({
                id: row.id,
                name: row.name,
                studentCode: row.studentCode,
              }))}
            />
          }
        >
          {achievements.length === 0 ? (
            <EmptyState
              title="No achievements recorded"
              description="Record a milestone to celebrate a student's progress."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {achievements.map((achievement) => (
                <li key={achievement.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {achievement.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {achievement.student.user.firstName}{" "}
                    {achievement.student.user.lastName} ·{" "}
                    {achievement.student.studentCode} ·{" "}
                    {achievement.awardedAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                  {achievement.description ? (
                    <p className="mt-1 text-sm text-slate-600">
                      {achievement.description}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </PageFrame>
  );
}
