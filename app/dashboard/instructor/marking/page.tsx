import Link from "next/link";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { buttonClass, EmptyState, PageFrame, PageHeader } from "@/src/components/uhms/primitives";
import type { ProjectReview } from "@/src/lib/project-review-types";
import { instructorProjectAssessmentWhere } from "@/src/lib/student-record-access";
import { activeHubId } from "@/src/lib/hub-access";
import MarkingWorkspace, {
  type MarkableSubmission,
  type ReviewableProject,
} from "./marking-workspace";

export const dynamic = "force-dynamic";

type AssessmentJson = ProjectReview;

export default async function InstructorMarkingPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; submission?: string }>;
}) {
  const [session, params] = await Promise.all([
    requireRole([UserRole.INSTRUCTOR]),
    searchParams,
  ]);
  const instructor = await prisma.instructor.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });
  const hubId = await activeHubId(session);
  const requestedSubmission = typeof params.submission === "string" ? params.submission : undefined;

  if (!instructor) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="Assessment" title="Marking & feedback" />
        <EmptyState
          title="No instructor profile"
          description="Ask an administrator to link your teaching record before marking work."
        />
      </PageFrame>
    );
  }

  const [submissions, projects] = await Promise.all([
    prisma.submission.findMany({
      where: {
        id: requestedSubmission,
        assignment: {
          cohort: {
            instructorId: instructor.id,
            ...(hubId ? { hubId } : {}),
          },
        },
      },
      orderBy: [{ status: "asc" }, { submittedAt: "desc" }],
      take: 100,
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        assignment: {
          select: {
            id: true,
            title: true,
            kind: true,
            maxScore: true,
            cohort: { select: { name: true, code: true } },
          },
        },
        grade: {
          select: { score: true, maxScore: true, feedback: true, gradedAt: true },
        },
      },
    }),
    prisma.projectAssessment.findMany({
      where: instructorProjectAssessmentWhere(session.user.id, hubId),
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        cohort: { select: { name: true, code: true } },
        reviewedBy: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  const markable: MarkableSubmission[] = submissions.map((submission) => ({
    id: submission.id,
    status: submission.status,
    submittedAt: submission.submittedAt.toISOString(),
    repoUrl: submission.repoUrl,
    content: submission.content,
    student: {
      id: submission.student.id,
      studentCode: submission.student.studentCode,
      name: `${submission.student.user.firstName} ${submission.student.user.lastName}`,
    },
    assignment: submission.assignment,
    grade: submission.grade
      ? {
          score: submission.grade.score,
          maxScore: submission.grade.maxScore,
          feedback: submission.grade.feedback,
          gradedAt: submission.grade.gradedAt.toISOString(),
        }
      : null,
  }));

  const reviewable: ReviewableProject[] = projects.map((project) => ({
    id: project.id,
    repoUrl: project.repoUrl,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    student: {
      id: project.student.id,
      studentCode: project.student.studentCode,
      name: `${project.student.user.firstName} ${project.student.user.lastName}`,
    },
    cohort: project.cohort,
    scope: project.scope,
    scopeRequirements: project.scopeRequirements,
    analysisError: project.analysisError,
    analyzedAt: project.analyzedAt ? project.analyzedAt.toISOString() : null,
    assessment: (project.assessmentJson as AssessmentJson | null) ?? null,
    instructorScore: project.instructorScore,
    instructorFeedback: project.instructorFeedback,
    overrideReason: project.overrideReason,
    reviewedAt: project.reviewedAt ? project.reviewedAt.toISOString() : null,
    reviewedBy: project.reviewedBy
      ? `${project.reviewedBy.firstName} ${project.reviewedBy.lastName}`.trim()
      : null,
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Assessment"
        title="Marking & project reviews"
        description="Grade submitted work with feedback, and review AI GitHub assessments before releasing your final score."
        actions={requestedSubmission ? <Link href="/dashboard/instructor/marking" className={buttonClass({ variant: "secondary" })}>Back to marking queue</Link> : undefined}
      />
      <MarkingWorkspace
        key={requestedSubmission ?? "queue"}
        submissions={markable}
        projects={reviewable}
        initialTab={!requestedSubmission && params.tab === "projects" ? "projects" : "submissions"}
        initialSubmission={requestedSubmission ? markable[0] : undefined}
      />
    </PageFrame>
  );
}
