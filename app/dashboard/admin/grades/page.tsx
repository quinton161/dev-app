import Link from "next/link";
import {
  AlertTriangle,
  Award,
  ClipboardCheck,
  Code2,
  ExternalLink,
  Percent,
} from "lucide-react";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { institutionReportingRoles } from "@/src/lib/assignment-access";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
  StatusBadge,
} from "@/src/components/uhms/primitives";

export const dynamic = "force-dynamic";

export default async function AdminGradesPage() {
  const session = await requireRole(institutionReportingRoles);
  const hubFilter = await activeHubFilter(session);
  const assignmentHubFilter = { assignment: { cohort: hubFilter } };

  const [grades, gradedSubmissions, projectAssessments] = await Promise.all([
    prisma.grade.findMany({
      where: { submission: assignmentHubFilter },
      orderBy: { gradedAt: "desc" },
      take: 100,
      include: {
        gradedBy: { select: { firstName: true, lastName: true } },
        submission: {
          select: {
            student: {
              select: {
                id: true,
                studentCode: true,
                user: { select: { firstName: true, lastName: true } },
              },
            },
            assignment: {
              select: {
                title: true,
                kind: true,
                cohort: { select: { name: true, code: true } },
              },
            },
          },
        },
      },
    }),
    prisma.submission.findMany({
      where: {
        grade: { isNot: null },
        ...assignmentHubFilter,
      },
      select: {
        studentId: true,
        grade: { select: { score: true, maxScore: true } },
      },
    }),
    prisma.projectAssessment.findMany({
      where: {
        OR: [
          { cohort: hubFilter },
          { student: { user: hubFilter } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        cohort: { select: { name: true, code: true } },
      },
    }),
  ]);

  const average =
    grades.length === 0
      ? null
      : Math.round(
          (grades.reduce((sum, grade) => sum + grade.score / grade.maxScore, 0) /
            grades.length) *
            100,
        );

  const perStudent = new Map<string, { total: number; count: number }>();
  for (const submission of gradedSubmissions) {
    if (!submission.grade) continue;
    const bucket = perStudent.get(submission.studentId) ?? { total: 0, count: 0 };
    bucket.total += (submission.grade.score / submission.grade.maxScore) * 100;
    bucket.count += 1;
    perStudent.set(submission.studentId, bucket);
  }

  const strugglingIds = Array.from(perStudent.entries())
    .map(([studentId, bucket]) => ({
      studentId,
      average: Math.round(bucket.total / bucket.count),
      assessments: bucket.count,
    }))
    .filter((entry) => entry.average < 50)
    .sort((a, b) => a.average - b.average)
    .slice(0, 6);

  const strugglingStudents =
    strugglingIds.length === 0
      ? []
      : await prisma.student.findMany({
          where: {
            id: { in: strugglingIds.map((entry) => entry.studentId) },
            user: hubFilter,
          },
          select: {
            id: true,
            studentCode: true,
            user: { select: { firstName: true, lastName: true } },
            enrollments: {
              where: { status: "ACTIVE" },
              select: { cohort: { select: { name: true } } },
            },
          },
        });

  const supportRows = strugglingIds
    .map((entry) => {
      const student = strugglingStudents.find((row) => row.id === entry.studentId);
      if (!student) return null;
      return {
        id: student.id,
        name: `${student.user.firstName} ${student.user.lastName}`,
        studentCode: student.studentCode,
        cohorts: student.enrollments.map((enrollment) => enrollment.cohort.name).join(", "),
        average: entry.average,
        assessments: entry.assessments,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const resultRows = grades.map((grade) => ({
    id: grade.id,
    studentName: `${grade.submission.student.user.firstName} ${grade.submission.student.user.lastName}`,
    studentId: grade.submission.student.id,
    studentCode: grade.submission.student.studentCode,
    assessment: grade.submission.assignment.title,
    kind: grade.submission.assignment.kind,
    cohort: grade.submission.assignment.cohort.name,
    percentage: Math.round((grade.score / grade.maxScore) * 100),
    score: `${grade.score}/${grade.maxScore}`,
    gradedBy: `${grade.gradedBy.firstName} ${grade.gradedBy.lastName}`,
    gradedAt: grade.gradedAt,
    feedback: grade.feedback,
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Assessment"
        title="Results & grades"
        description="Every recorded mark, cohort result and GitHub project assessment in one register."
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Graded submissions"
          value={grades.length}
          detail="Latest 100 results below"
          icon={ClipboardCheck}
        />
        <MetricCard
          label="Average result"
          value={average === null ? "—" : `${average}%`}
          detail="Across recorded marks"
          icon={Percent}
          tone="emerald"
        />
        <MetricCard
          label="Students needing support"
          value={supportRows.length}
          detail="Averaging below 50%"
          icon={AlertTriangle}
          tone="rose"
        />
        <MetricCard
          label="Project assessments"
          value={projectAssessments.length}
          detail="GitHub repositories reviewed"
          icon={Award}
          tone="amber"
        />
      </StatGrid>

      <Panel
        className="mt-6"
        title="Students needing support"
        description="Students averaging below 50% across graded work."
      >
        {supportRows.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No students below the threshold"
            description="Every student with recorded marks is currently averaging 50% or higher."
          />
        ) : (
          <DataTable
            caption="Students needing support"
            rows={supportRows}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: "student",
                header: "Student",
                cell: (row) => (
                  <Link
                    href={`/dashboard/students/${row.id}`}
                    className="font-semibold text-slate-900 hover:text-uhms-blue"
                  >
                    {row.name}
                    <span className="mt-0.5 block text-xs font-normal text-slate-500">
                      {row.studentCode}
                    </span>
                  </Link>
                ),
              },
              {
                key: "cohorts",
                header: "Cohorts",
                cell: (row) => <span className="text-slate-600">{row.cohorts || "None"}</span>,
              },
              {
                key: "assessments",
                header: "Marks",
                align: "right",
                cell: (row) => <span className="tabular-nums">{row.assessments}</span>,
              },
              {
                key: "average",
                header: "Average",
                align: "right",
                cell: (row) => (
                  <span className="font-semibold text-rose-700 tabular-nums">
                    {row.average}%
                  </span>
                ),
              },
            ]}
          />
        )}
      </Panel>

      <Panel
        className="mt-6"
        title="Results register"
        description="Most recently graded submissions."
      >
        {resultRows.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No results recorded"
            description="Marks appear here as instructors grade student submissions."
          />
        ) : (
          <DataTable
            caption="Results register"
            rows={resultRows}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: "student",
                header: "Student",
                cell: (row) => (
                  <Link
                    href={`/dashboard/students/${row.studentId}`}
                    className="font-medium text-slate-900 hover:text-uhms-blue"
                  >
                    {row.studentName}
                    <span className="mt-0.5 block text-xs font-normal text-slate-500">
                      {row.studentCode}
                    </span>
                  </Link>
                ),
              },
              {
                key: "assessment",
                header: "Assessment",
                cell: (row) => (
                  <>
                    <span className="text-slate-800">{row.assessment}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {row.kind === "WEEKLY_TEST" ? "Weekly test" : row.kind === "PROJECT" ? "Project" : "Assignment"} · {row.cohort}
                    </span>
                  </>
                ),
              },
              {
                key: "score",
                header: "Score",
                align: "right",
                cell: (row) => (
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {row.score}
                  </span>
                ),
              },
              {
                key: "percentage",
                header: "%",
                align: "right",
                cell: (row) => (
                  <span
                    className={
                      row.percentage >= 50
                        ? "font-semibold text-emerald-700 tabular-nums"
                        : "font-semibold text-rose-700 tabular-nums"
                    }
                  >
                    {row.percentage}%
                  </span>
                ),
              },
              {
                key: "graded",
                header: "Marked",
                cell: (row) => (
                  <span className="whitespace-nowrap text-slate-600">
                    {row.gradedBy}
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {row.gradedAt.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Panel>

      <div id="project-assessments" className="mt-6 scroll-mt-24">
        <Panel
          title="GitHub project assessments"
          description="AI-assisted repository reviews awaiting or completed by instructors."
        >
          {projectAssessments.length === 0 ? (
            <EmptyState
              icon={Code2}
              title="No project assessments"
              description="Repository reviews appear here when students submit GitHub projects."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {projectAssessments.map((assessment) => (
                <li
                  key={assessment.id}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {assessment.student.user.firstName}{" "}
                      {assessment.student.user.lastName}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {assessment.student.studentCode}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {assessment.cohort?.name ?? "No cohort"} · submitted{" "}
                      {assessment.createdAt.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusBadge status={assessment.status} />
                    <a
                      href={assessment.repoUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-uhms-blue hover:text-blue-800"
                    >
                      Repository
                      <ExternalLink size={13} aria-hidden="true" />
                    </a>
                    <Link
                      href={`/dashboard/students/${assessment.student.id}`}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Open record
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </PageFrame>
  );
}
