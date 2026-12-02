import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { requireRole } from "@/src/lib/authorization";
import { activeHubFilter } from "@/src/lib/hub-access";
import { EmptyState, PageFrame, PageHeader } from "@/src/components/uhms/primitives";
import LessonWorkspace, { type LessonItem } from "./lesson-workspace";

export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export default async function InstructorLessonsPage() {
  const session = await requireRole([UserRole.INSTRUCTOR]);
  const hubFilter = await activeHubFilter(session);
  const instructor = await prisma.instructor.findUnique({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (!instructor) {
    return (
      <PageFrame maxWidth="5xl">
        <PageHeader eyebrow="My teaching" title="Daily lesson plans" />
        <EmptyState
          title="No instructor profile"
          description="Ask an administrator to link your teaching record before recording lessons."
        />
      </PageFrame>
    );
  }

  const today = utcDay();
  const rangeStart = new Date(today.getTime() - 21 * DAY_MS);
  const rangeEnd = new Date(today.getTime() + 21 * DAY_MS);

  const [cohorts, items] = await Promise.all([
    prisma.cohort.findMany({
      where: { ...hubFilter, instructorId: instructor.id },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        code: true,
        enrollments: {
          where: { status: "ACTIVE" },
          select: {
            student: {
              select: {
                id: true,
                studentCode: true,
                user: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    }),
    prisma.teachingPlanItem.findMany({
      where: {
        date: { gte: rangeStart, lte: rangeEnd },
        plan: {
          cohort: { ...hubFilter, instructorId: instructor.id },
        },
      },
      orderBy: [{ date: "asc" }, { title: "asc" }],
      include: {
        plan: {
          select: {
            title: true,
            cohort: { select: { id: true, name: true, code: true } },
          },
        },
        attendance: {
          select: {
            studentId: true,
            status: true,
            checkedInAt: true,
            source: true,
          },
        },
        record: {
          select: {
            status: true,
            topicsCovered: true,
            understanding: true,
            challenges: true,
            outstanding: true,
            deviation: true,
            attendance: { select: { studentId: true, status: true } },
          },
        },
      },
    }),
  ]);

  const lessonItems: LessonItem[] = items.map((item) => ({
    id: item.id,
    date: item.date.toISOString(),
    title: item.title,
    objectives: item.objectives,
    activities: item.activities,
    planTitle: item.plan.title,
    cohort: item.plan.cohort,
    timeZone: item.timeZone,
    checkIns: item.attendance.map((entry) => ({
      studentId: entry.studentId,
      status: entry.status,
      checkedInAt: entry.checkedInAt?.toISOString() ?? null,
      source: entry.source,
    })),
    record: item.record
      ? {
          status: item.record.status,
          topicsCovered: item.record.topicsCovered,
          understanding: item.record.understanding,
          challenges: item.record.challenges,
          outstanding: item.record.outstanding,
          deviation: item.record.deviation,
          attendance: item.record.attendance.map((entry) => ({
            studentId: entry.studentId,
            status: entry.status,
          })),
        }
      : null,
  }));

  return (
    <PageFrame>
      <PageHeader
        eyebrow="My teaching"
        title="Daily lesson plans"
        description="Open any lesson to record what was actually taught, how students coped, the challenges you met and which students attended."
      />
      <LessonWorkspace
        items={lessonItems}
        todayIso={today.toISOString().slice(0, 10)}
        cohorts={cohorts.map((cohort) => ({
          id: cohort.id,
          name: cohort.name,
          code: cohort.code,
          students: cohort.enrollments.map((entry) => ({
            id: entry.student.id,
            studentCode: entry.student.studentCode,
            name: `${entry.student.user.firstName} ${entry.student.user.lastName}`,
          })),
        }))}
      />
    </PageFrame>
  );
}
