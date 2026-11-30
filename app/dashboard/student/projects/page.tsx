import { ExternalLink } from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { getStudentProfile } from "@/src/lib/student-portal";
import {
  EmptyState,
  PageFrame,
  PageHeader,
  StatusBadge,
} from "@/src/components/uhms/primitives";
import ProjectReviewReport, {
  ProjectScopeBlock,
} from "@/src/components/uhms/project-review-report";
import type { ProjectReview } from "@/src/lib/project-review-types";
import ProjectSubmissionForm from "./project-submission-form";

export const dynamic = "force-dynamic";

function formatDate(value: Date) {
  return value.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function StudentProjectsPage() {
  const session = await requireRole([UserRole.STUDENT]);
  const profile = await getStudentProfile(session.user.id);

  if (!profile) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="My work" title="My projects" />
        <EmptyState
          title="No student profile"
          description="Ask an administrator to link your student record before submitting a project."
        />
      </PageFrame>
    );
  }

  const projects = await prisma.projectAssessment.findMany({
    where: { studentId: profile.id },
    orderBy: { createdAt: "desc" },
    include: {
      cohort: { select: { name: true, code: true } },
    },
  });

  const reviewed = projects.filter((project) => project.reviewedAt !== null);
  const pending = projects.filter((project) => project.reviewedAt === null);
  const scored = reviewed
    .map((project) => project.instructorScore)
    .filter((score): score is number => score !== null);
  const averageProject =
    scored.length === 0
      ? null
      : Math.round(scored.reduce((sum, score) => sum + score, 0) / scored.length);

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My work"
        title="My projects"
        description="Submit a repository and the scope it should deliver. The AI reviewer checks the code against your scope, and your instructor confirms the final score."
        actions={<ProjectSubmissionForm />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-hairline bg-surface p-5 shadow-panel">
          <p className="text-sm font-medium text-slate-600">Projects submitted</p>
          <p className="mt-2 text-3xl font-bold text-slate-950 tabular-nums">
            {projects.length}
          </p>
        </article>
        <article className="rounded-2xl border border-hairline bg-surface p-5 shadow-panel">
          <p className="text-sm font-medium text-slate-600">Awaiting review</p>
          <p className="mt-2 text-3xl font-bold text-slate-950 tabular-nums">
            {pending.length}
          </p>
        </article>
        <article className="rounded-2xl border border-hairline bg-surface p-5 shadow-panel">
          <p className="text-sm font-medium text-slate-600">Average final score</p>
          <p className="mt-2 text-3xl font-bold text-slate-950 tabular-nums">
            {averageProject === null ? "—" : `${averageProject}/100`}
          </p>
        </article>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={ExternalLink}
          title="No projects yet"
          description="Submit the URL of your public GitHub repository together with its scope. The AI report is ready in seconds, and your instructor releases the final score."
          action={<ProjectSubmissionForm />}
        />
      ) : (
        <ul className="space-y-5">
          {projects.map((project) => {
            const review = (project.assessmentJson as ProjectReview | null) ?? null;
            return (
              <li
                key={project.id}
                className="rounded-2xl border border-hairline bg-surface p-5 shadow-panel sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <a
                      href={project.repoUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold break-all text-uhms-blue hover:text-blue-800"
                    >
                      {project.repoUrl}
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                    <p className="mt-1 text-xs text-slate-500">
                      Submitted {formatDate(project.createdAt)}
                      {project.cohort
                        ? ` · ${project.cohort.name} (${project.cohort.code})`
                        : ""}
                    </p>
                  </div>
                  <StatusBadge
                    status={project.reviewedAt ? "REVIEWED" : project.status}
                  />
                </div>

                {project.scope ? (
                  <div className="mt-4">
                    <ProjectScopeBlock scope={project.scope} />
                  </div>
                ) : null}

                {review ? (
                  <div className="mt-4">
                    <ProjectReviewReport review={review} />
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    {project.analysisError
                      ? `The AI review could not run: ${project.analysisError} Your instructor can retry it.`
                      : "Waiting for the AI review to run on this repository."}
                  </p>
                )}

                {project.reviewedAt ? (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-sm font-semibold text-emerald-950">
                      Instructor review · {formatDate(project.reviewedAt)}
                    </p>
                    {project.instructorScore !== null ? (
                      <p className="mt-1 text-sm font-semibold text-emerald-900">
                        Final score: {project.instructorScore}/100
                      </p>
                    ) : null}
                    {project.instructorFeedback ? (
                      <p className="mt-2 text-sm leading-6 whitespace-pre-wrap text-emerald-900/90">
                        {project.instructorFeedback}
                      </p>
                    ) : null}
                    {project.overrideReason ? (
                      <p className="mt-2 text-xs text-emerald-800/80">
                        Score note: {project.overrideReason}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Waiting for your instructor to review this project and approve
                    the final score.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </PageFrame>
  );
}
