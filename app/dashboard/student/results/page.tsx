import Link from "next/link";
import { ClipboardCheck, TrendingUp } from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { getStudentProfile } from "@/src/lib/student-portal";
import {
  BarChart,
  buttonClass,
  DataTable,
  EmptyState,
  MetricCard,
  PageFrame,
  PageHeader,
  Panel,
  StatGrid,
  StatusBadge,
  TrendChart,
} from "@/src/components/uhms/primitives";

export const dynamic = "force-dynamic";

function formatDate(value: Date) {
  return value.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function StudentResultsPage() {
  const session = await requireRole([UserRole.STUDENT]);
  const profile = await getStudentProfile(session.user.id);

  if (!profile) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="Assessments" title="Results & feedback" />
        <EmptyState
          title="No student profile"
          description="Ask an administrator to link your student record before results can load."
        />
      </PageFrame>
    );
  }

  const [marks, awaiting] = await Promise.all([
    prisma.grade.findMany({
      where: { submission: { studentId: profile.id } },
      orderBy: { gradedAt: "asc" },
      include: {
        submission: {
          select: {
            id: true,
            assignment: {
              select: {
                id: true,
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
      where: { studentId: profile.id, grade: null },
      orderBy: { submittedAt: "desc" },
      include: {
        assignment: {
          select: {
            title: true,
            kind: true,
            cohort: { select: { name: true, code: true } },
          },
        },
      },
    }),
  ]);

  const percentages = marks.map((mark) => ({
    score: mark.score,
    max: Math.max(1, mark.maxScore),
    percent: Math.round((mark.score / Math.max(1, mark.maxScore)) * 100),
  }));
  const average =
    percentages.length === 0
      ? null
      : Math.round(
          percentages.reduce((sum, entry) => sum + entry.percent, 0) /
            percentages.length,
        );
  const best =
    percentages.length === 0
      ? null
      : Math.max(...percentages.map((entry) => entry.percent));

  const byCohort = new Map<string, { total: number; count: number }>();
  for (const mark of marks) {
    const code = mark.submission.assignment.cohort.code;
    const entry = byCohort.get(code) ?? { total: 0, count: 0 };
    entry.total += Math.round((mark.score / Math.max(1, mark.maxScore)) * 100);
    entry.count += 1;
    byCohort.set(code, entry);
  }
  const cohortBars = [...byCohort.entries()].map(([label, entry]) => ({
    label,
    value: Math.round(entry.total / entry.count),
    tone: "blue" as const,
  }));

  const trend = marks.slice(-10).map((mark) => ({
    label: new Date(mark.gradedAt).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    }),
    value: Math.round((mark.score / Math.max(1, mark.maxScore)) * 100),
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Assessments"
        title="Results & feedback"
        description="Every mark recorded for your submissions, with your instructor's written feedback and your performance trend."
        actions={
          <Link
            href="/dashboard/student/assignments"
            className={buttonClass({ variant: "secondary" })}
          >
            Open my work
          </Link>
        }
      />

      <StatGrid columns={4}>
        <MetricCard
          label="Average"
          value={average === null ? "—" : `${average}%`}
          detail={`${marks.length} graded assessment${marks.length === 1 ? "" : "s"}`}
          icon={TrendingUp}
          tone="emerald"
        />
        <MetricCard
          label="Best result"
          value={best === null ? "—" : `${best}%`}
          detail="Highest percentage so far"
          icon={ClipboardCheck}
          tone="emerald"
        />
        <MetricCard
          label="Awaiting marks"
          value={awaiting.length}
          detail="Submitted work not yet graded"
          icon={ClipboardCheck}
          tone="amber"
        />
        <MetricCard
          label="Assessments passed"
          value={percentages.filter((entry) => entry.percent >= 50).length}
          detail="At or above 50%"
          icon={ClipboardCheck}
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Panel
          title="Performance trend"
          description="Your percentage for each graded assessment, oldest to newest."
        >
          {trend.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No trend yet"
              description="Your trend line appears after your first assessment is marked."
            />
          ) : (
            <TrendChart points={trend} label="Assessment score trend" />
          )}
        </Panel>

        <Panel
          title="Performance by cohort"
          description="Average percentage in each cohort you belong to."
        >
          {cohortBars.length === 0 ? (
            <EmptyState
              title="No cohort results"
              description="Cohort comparisons appear once work is graded."
            />
          ) : (
            <BarChart
              data={cohortBars}
              label="Average score by cohort"
              valueSuffix="%"
            />
          )}
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title="Results register"
        description="Newest marks first, including feedback."
      >
        <DataTable
          caption="My results"
          rows={[...marks].reverse()}
          getRowKey={(mark) => mark.id}
          empty={
            <EmptyState
              icon={ClipboardCheck}
              title="No marks yet"
              description="When your instructor marks your work, the score and feedback appear here."
            />
          }
          columns={[
            {
              key: "assessment",
              header: "Assessment",
              cell: (mark) => (
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {mark.submission.assignment.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {mark.submission.assignment.kind === "WEEKLY_TEST"
                      ? "Friday test"
                      : mark.submission.assignment.kind === "PROJECT"
                        ? "Project"
                        : "Assignment"}{" "}
                    · {mark.submission.assignment.cohort.code}
                  </p>
                </div>
              ),
            },
            {
              key: "graded",
              header: "Marked",
              cell: (mark) => (
                <span className="whitespace-nowrap text-slate-600">
                  {formatDate(mark.gradedAt)}
                </span>
              ),
            },
            {
              key: "score",
              header: "Score",
              align: "right",
              cell: (mark) => (
                <span className="font-semibold text-slate-900 tabular-nums">
                  {mark.score}/{mark.maxScore}
                </span>
              ),
            },
            {
              key: "percent",
              header: "Percent",
              align: "right",
              cell: (mark) => {
                const percent = Math.round(
                  (mark.score / Math.max(1, mark.maxScore)) * 100,
                );
                return (
                  <span
                    className={
                      percent >= 50
                        ? "font-semibold text-emerald-700 tabular-nums"
                        : "font-semibold text-rose-700 tabular-nums"
                    }
                  >
                    {percent}%
                  </span>
                );
              },
            },
            {
              key: "status",
              header: "Status",
              align: "right",
              cell: () => <StatusBadge status="GRADED" />,
            },
          ]}
        />
      </Panel>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
        <Panel
          title="Feedback"
          description="Written comments released with your marks."
        >
          {marks.filter((mark) => mark.feedback).length === 0 ? (
            <EmptyState
              title="No written feedback"
              description="Your instructor has not added comments to your marked work yet."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {[...marks]
                .reverse()
                .filter((mark) => mark.feedback)
                .map((mark) => (
                  <li key={mark.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {mark.submission.assignment.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDate(mark.gradedAt)} · {mark.score}/{mark.maxScore}
                    </p>
                    <p className="mt-2 text-sm leading-6 whitespace-pre-wrap text-slate-600">
                      {mark.feedback}
                    </p>
                  </li>
                ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Submitted, awaiting marks"
          description="Work your instructor has received but not graded yet."
        >
          {awaiting.length === 0 ? (
            <EmptyState
              title="Nothing awaiting marks"
              description="Every submission you have made has been graded."
            />
          ) : (
            <ul className="divide-y divide-white/50">
              {awaiting.map((submission) => (
                <li
                  key={submission.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {submission.assignment.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {submission.assignment.cohort.code} · handed in{" "}
                      {formatDate(submission.submittedAt)}
                    </p>
                  </div>
                  <StatusBadge status="SUBMITTED" />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </PageFrame>
  );
}
