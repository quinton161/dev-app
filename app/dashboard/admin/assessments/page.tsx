import { ClipboardCheck, FileCheck2, ListChecks, Percent } from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  MetricCard,
  PageFrame,
  PageHeader,
  StatGrid,
} from "@/src/components/uhms/primitives";
import AssignmentManager, {
  type ManagedAssignment,
} from "@/src/components/uhms/assignment-manager";

export const dynamic = "force-dynamic";

export default async function AdminAssessmentsPage() {
  const session = await requireRole([
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.ACADEMIC_COORDINATOR,
  ]);
  const hubFilter = await activeHubFilter(session);

  const [cohorts, curricula, assignments] = await Promise.all([
    prisma.cohort.findMany({
      where: { ...hubFilter, status: { in: ["ACTIVE", "PLANNED"] } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        instructor: { select: { user: { select: { firstName: true, lastName: true } } } },
        enrollments: { where: { status: "ACTIVE" }, select: { id: true } },
      },
    }),
    prisma.curriculum.findMany({
      where: { ...hubFilter, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, type: true },
    }),
    prisma.assignment.findMany({
      where: { cohort: hubFilter },
      orderBy: [{ dueAt: "desc" }],
      include: {
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true } },
        submissions: {
          select: {
            id: true,
            status: true,
            submittedAt: true,
            grade: { select: { score: true, maxScore: true } },
          },
        },
      },
    }),
  ]);

  const canCreate = true;

  const managed: ManagedAssignment[] = assignments.map((assignment) => {
    const graded = assignment.submissions.filter((submission) => submission.grade);
    const average =
      graded.length === 0
        ? null
        : Math.round(
            (graded.reduce(
              (sum, submission) =>
                sum + submission.grade!.score / submission.grade!.maxScore,
              0,
            ) /
              graded.length) *
              100,
          );

    return {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      kind: assignment.kind,
      status: assignment.status,
      dueAt: assignment.dueAt.toISOString(),
      maxScore: assignment.maxScore,
      cohort: assignment.cohort,
      curriculum: assignment.curriculum,
      submitted: assignment.submissions.length,
      graded: graded.length,
      average,
    };
  });

  const published = managed.filter((assignment) => assignment.status === "PUBLISHED");
  const drafts = managed.filter((assignment) => assignment.status === "DRAFT");
  const tests = managed.filter((assignment) => assignment.kind === "WEEKLY_TEST");
  const gradedTotal = managed.reduce((sum, assignment) => sum + assignment.graded, 0);
  const averageOverall =
    gradedTotal === 0
      ? null
      : Math.round(
          managed
            .filter((assignment) => assignment.average !== null)
            .reduce((sum, assignment) => sum + (assignment.average ?? 0), 0) /
            managed.filter((assignment) => assignment.average !== null).length,
        );

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Assessment"
        title="Assignments & weekly tests"
        description="Create assignments and Friday weekly tests, publish them to a cohort and monitor submission and marking progress."
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Published"
          value={published.length}
          detail="Visible to students"
          icon={FileCheck2}
          tone="emerald"
        />
        <MetricCard
          label="Drafts"
          value={drafts.length}
          detail="Not yet released"
          icon={ClipboardCheck}
          tone="amber"
        />
        <MetricCard
          label="Weekly tests"
          value={tests.length}
          detail="Friday assessments"
          icon={ListChecks}
          tone="slate"
        />
        <MetricCard
          label="Average result"
          value={averageOverall === null ? "—" : `${averageOverall}%`}
          detail={`${gradedTotal} graded submission${gradedTotal === 1 ? "" : "s"}`}
          icon={Percent}
        />
      </StatGrid>

      <div className="mt-6">
        <AssignmentManager
          canCreate={canCreate}
          cohorts={cohorts.map((cohort) => ({
            id: cohort.id,
            name: cohort.name,
            code: cohort.code,
            activeStudents: cohort.enrollments.length,
            instructor: cohort.instructor
              ? `${cohort.instructor.user.firstName} ${cohort.instructor.user.lastName}`
              : "Unassigned",
          }))}
          curricula={curricula}
          assignments={managed}
        />
      </div>
    </PageFrame>
  );
}
