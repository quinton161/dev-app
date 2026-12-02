import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import { EmptyState, PageFrame, PageHeader } from "@/src/components/uhms/primitives";
import AssignmentManager, {
  type ManagedAssignment,
} from "@/src/components/uhms/assignment-manager";

export const dynamic = "force-dynamic";

export default async function InstructorAssignmentsPage() {
  const session = await requireRole([UserRole.INSTRUCTOR]);
  const hubFilter = await activeHubFilter(session);
  const instructor = await prisma.instructor.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (!instructor) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="My teaching" title="Assignments & tests" />
        <EmptyState
          title="No instructor profile"
          description="Ask an administrator to link your teaching record before creating assessments."
        />
      </PageFrame>
    );
  }

  const [cohorts, curricula, assignments] = await Promise.all([
    prisma.cohort.findMany({
      where: {
        ...hubFilter,
        instructorId: instructor.id,
        status: { in: ["ACTIVE", "PLANNED"] },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        enrollments: { where: { status: "ACTIVE" }, select: { id: true } },
      },
    }),
    prisma.curriculum.findMany({
      where: { ...hubFilter, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, type: true },
    }),
    prisma.assignment.findMany({
      where: { cohort: { ...hubFilter, instructorId: instructor.id } },
      orderBy: { dueAt: "desc" },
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

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My teaching"
        title="Assignments & weekly tests"
        description="Create work for your cohorts, publish it to students and keep Friday tests on schedule."
      />
      <AssignmentManager
        canCreate
        cohorts={cohorts.map((cohort) => ({
          id: cohort.id,
          name: cohort.name,
          code: cohort.code,
          activeStudents: cohort.enrollments.length,
          instructor: "You",
        }))}
        curricula={curricula}
        assignments={managed}
      />
    </PageFrame>
  );
}
