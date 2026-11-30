import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { getStudentProfile } from "@/src/lib/student-portal";
import {
  EmptyState,
  PageFrame,
  PageHeader,
} from "@/src/components/uhms/primitives";
import StudentWork, { type StudentAssignment } from "./student-work";

export const dynamic = "force-dynamic";

function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export default async function StudentAssignmentsPage() {
  const session = await requireRole([UserRole.STUDENT]);
  const profile = await getStudentProfile(session.user.id);

  if (!profile) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="My work" title="Assignments & tests" />
        <EmptyState
          title="No student profile"
          description="Ask an administrator to link your student record before submitting work."
        />
      </PageFrame>
    );
  }

  const assignments = await prisma.assignment.findMany({
    where: {
      status: "PUBLISHED",
      cohort: {
        enrollments: { some: { status: "ACTIVE", studentId: profile.id } },
      },
    },
    orderBy: [{ dueAt: "asc" }, { title: "asc" }],
    include: {
      cohort: { select: { name: true, code: true } },
      module: { select: { number: true, title: true } },
      topic: { select: { number: true, title: true } },
      submissions: {
        where: { studentId: profile.id },
        select: {
          id: true,
          status: true,
          repoUrl: true,
          content: true,
          attachmentName: true,
          attachmentSize: true,
          submittedAt: true,
          grade: {
            select: {
              score: true,
              maxScore: true,
              feedback: true,
              gradedAt: true,
            },
          },
        },
      },
    },
  });

  const today = utcDay();
  const rows: StudentAssignment[] = assignments.map((assignment) => {
    const submission = assignment.submissions[0] ?? null;
    return {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      kind: assignment.kind,
      dueAt: assignment.dueAt.toISOString(),
      maxScore: assignment.maxScore,
      cohort: assignment.cohort,
      module: assignment.module,
      topic: assignment.topic,
      isOverdue: !submission && assignment.dueAt.getTime() < today.getTime(),
      submission: submission
        ? {
            id: submission.id,
            status: submission.status,
            repoUrl: submission.repoUrl,
            content: submission.content,
            attachmentName: submission.attachmentName,
            attachmentSize: submission.attachmentSize,
            submittedAt: submission.submittedAt.toISOString(),
            grade: submission.grade
              ? {
                  score: submission.grade.score,
                  maxScore: submission.grade.maxScore,
                  feedback: submission.grade.feedback,
                  gradedAt: submission.grade.gradedAt.toISOString(),
                }
              : null,
          }
        : null,
    };
  });

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My work"
        title="Assignments & tests"
        description="Every assessment published to your cohorts. Attach a file, link a repository and add notes before handing in. Weekly tests are always due on a Friday."
      />
      <StudentWork assignments={rows} />
    </PageFrame>
  );
}
