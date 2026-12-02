import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  EmptyState,
  PageFrame,
  PageHeader,
  Panel,
  StatusBadge,
} from "@/src/components/uhms/primitives";
import ReportForm, { type SubmittedReport } from "./report-form";

export const dynamic = "force-dynamic";

export default async function InstructorReportsPage() {
  const session = await requireRole([UserRole.INSTRUCTOR]);
  const hubFilter = await activeHubFilter(session);
  const instructor = await prisma.instructor.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (!instructor) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="Reporting" title="Teaching reports" />
        <EmptyState
          title="No instructor profile"
          description="Ask an administrator to link your teaching record before submitting reports."
        />
      </PageFrame>
    );
  }

  const [cohorts, reports] = await Promise.all([
    prisma.cohort.findMany({
      where: { ...hubFilter, instructorId: instructor.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, status: true },
    }),
    prisma.teachingReport.findMany({
      where: { instructorId: instructor.id, cohort: hubFilter },
      orderBy: [{ reportDate: "desc" }],
      take: 30,
      include: { cohort: { select: { name: true, code: true } } },
    }),
  ]);

  const submitted: SubmittedReport[] = reports.map((report) => ({
    id: report.id,
    type: report.type,
    reportDate: report.reportDate.toISOString(),
    weekStart: report.weekStart ? report.weekStart.toISOString() : null,
    topicsPlanned: report.topicsPlanned,
    topicsCovered: report.topicsCovered,
    practicalWork: report.practicalWork,
    participation: report.participation,
    achievements: report.achievements,
    challenges: report.challenges,
    outstanding: report.outstanding,
    nextSteps: report.nextSteps,
    status: report.status,
    cohort: report.cohort,
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="Reporting"
        title="Daily & weekly teaching reports"
        description="Close every teaching day with what was planned, what was taught and what comes next. Weekly reports summarise your daily reports automatically."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_1.05fr]">
        <ReportForm cohorts={cohorts} />

        <div className="space-y-4">
          {submitted.length === 0 ? (
            <Panel title="Submitted reports">
              <EmptyState
                title="No reports yet"
                description="Your submitted daily and weekly reports appear here."
              />
            </Panel>
          ) : (
            submitted.map((report) => (
              <Panel
                key={report.id}
                title={
                  report.type === "WEEKLY"
                    ? `Weekly report · ${report.cohort.code}`
                    : `Daily report · ${report.cohort.code}`
                }
                description={new Date(report.reportDate).toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
                actions={<StatusBadge status={report.status} />}
              >
                <dl className="space-y-3 text-sm">
                  {report.topicsCovered.length > 0 ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Topics covered
                      </dt>
                      <dd className="mt-1 text-slate-700">
                        {report.topicsCovered.join(", ")}
                      </dd>
                    </div>
                  ) : null}
                  {report.achievements ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Achievements
                      </dt>
                      <dd className="mt-1 text-slate-700">{report.achievements}</dd>
                    </div>
                  ) : null}
                  {report.challenges ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Challenges
                      </dt>
                      <dd className="mt-1 text-slate-700">{report.challenges}</dd>
                    </div>
                  ) : null}
                  {report.outstanding ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Outstanding
                      </dt>
                      <dd className="mt-1 text-slate-700">{report.outstanding}</dd>
                    </div>
                  ) : null}
                  {report.nextSteps ? (
                    <div>
                      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                        Next steps
                      </dt>
                      <dd className="mt-1 text-slate-700">{report.nextSteps}</dd>
                    </div>
                  ) : null}
                </dl>
              </Panel>
            ))
          )}
        </div>
      </div>
    </PageFrame>
  );
}
