import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/src/generated/prisma/client";
import { LessonPlanStatus } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  requireLessonPlanStaff,
  uploadForSession,
} from "@/src/lib/lesson-plan-access";
import {
  hasBlockingConflicts,
  matchExistingSchedule,
  parseStoredReview,
  planItemTimestamps,
  plannedLessonSchema,
  sortLessons,
} from "@/src/lib/lesson-plan-draft";
import { assembleReview, reviewWeekStart } from "@/src/lib/lesson-plan-review";
import { notifyPlanPublished } from "@/src/lib/notifications";
import { isValidTimeZone } from "@/src/lib/time-zone";
import { defaultLessonWindow } from "@/src/lib/lesson-schedule";

const publishSchema = z.strictObject({
  lessons: z.array(plannedLessonSchema).min(1).max(300),
  weekStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  timeZone: z.string().trim().min(1).max(64),
  confirmTimeZone: z.literal(true),
  notes: z.array(z.string().trim().max(300)).max(20).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ uploadId: string }> },
) {
  const authorization = await requireLessonPlanStaff();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { uploadId } = await params;
  const upload = await uploadForSession(uploadId, authorization.session);

  if (!upload || !upload.cohort) {
    return NextResponse.json(
      { message: "Lesson plan upload not found." },
      { status: 404 },
    );
  }

  if (upload.status !== LessonPlanStatus.REVIEW_READY) {
    return NextResponse.json(
      {
        message:
          upload.status === LessonPlanStatus.PUBLISHED
            ? "This plan is already published. Upload a revised document to change it."
            : "This lesson plan is not ready to publish.",
      },
      { status: 409 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = publishSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message:
          "Confirm the teaching time zone and keep at least one valid lesson before publishing.",
      },
      { status: 400 },
    );
  }

  if (!isValidTimeZone(validation.data.timeZone)) {
    return NextResponse.json(
      { message: "Choose a valid IANA time zone." },
      { status: 400 },
    );
  }

  const lessons = sortLessons(validation.data.lessons);
  const missingDates = lessons
    .map((lesson, index) => (lesson.date ? null : index))
    .filter((index): index is number => index !== null);

  if (missingDates.length > 0) {
    return NextResponse.json(
      {
        message: "Every lesson needs a date before the calendar can be published.",
        missingLessonIndexes: missingDates,
      },
      { status: 400 },
    );
  }

  const stored = parseStoredReview(upload.extractedJson);
  if (!stored) {
    return NextResponse.json(
      { message: "Analyse this lesson plan again before publishing it." },
      { status: 409 },
    );
  }

  const review = await assembleReview({
    cohort: { id: upload.cohort.id, name: upload.cohort.name },
    curriculumId: upload.curriculumId,
    instructorId: upload.instructorId,
    previousPlanId: upload.previousUpload?.planId ?? null,
    lessons,
    draft: stored.draft,
    weekStart: validation.data.weekStart,
    timeZone: validation.data.timeZone,
    assumedWeekStart: stored.assumedWeekStart,
    assumedTimeZone: false,
    notes: validation.data.notes ?? stored.notes,
  });

  if (hasBlockingConflicts(review.conflicts)) {
    return NextResponse.json(
      {
        message:
          "Resolve the scheduling conflicts before publishing. Drafts are never overwritten silently.",
        conflicts: review.conflicts.filter(
          (conflict) => conflict.severity === "error",
        ),
      },
      { status: 409 },
    );
  }

  const weekStart =
    reviewWeekStart(lessons, validation.data.weekStart) ??
    validation.data.weekStart ??
    new Date().toISOString().slice(0, 10);

  const existingPlanId = upload.previousUpload?.planId ?? null;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // A plan may cover several weeks; name it by the range it actually spans.
      const lessonDates = lessons
        .map((lesson) => lesson.date)
        .filter((date): date is string => Boolean(date))
        .sort();
      const lastLessonDate = lessonDates[lessonDates.length - 1] ?? weekStart;
      const spansMoreThanOneWeek =
        Date.parse(`${lastLessonDate}T00:00:00.000Z`) -
          Date.parse(`${weekStart}T00:00:00.000Z`) >
        6 * 86_400_000;
      const planTitle = spansMoreThanOneWeek
        ? `${upload.cohort!.code} · Weeks of ${weekStart} – ${lastLessonDate}`
        : `${upload.cohort!.code} · Week of ${weekStart}`;
      const plan = existingPlanId
        ? await tx.teachingPlan.update({
            where: { id: existingPlanId },
            data: {
              title: planTitle,
              weekStart: new Date(`${weekStart}T00:00:00.000Z`),
              curriculumId: upload.curriculumId ?? undefined,
              instructorId: upload.cohort!.instructorId ?? undefined,
              status: "APPROVED",
              approvedAt: new Date(),
              approvedById: authorization.session.user.id,
            },
            select: { id: true },
          })
        : await tx.teachingPlan.create({
            data: {
              cohortId: upload.cohort!.id,
              curriculumId: upload.curriculumId ?? undefined,
              instructorId: upload.cohort!.instructorId ?? undefined,
              title: planTitle,
              weekStart: new Date(`${weekStart}T00:00:00.000Z`),
              status: "APPROVED",
              approvedAt: new Date(),
              approvedById: authorization.session.user.id,
            },
            select: { id: true },
          });

      const existingItems = existingPlanId
        ? await tx.teachingPlanItem.findMany({
            where: { planId: plan.id },
            select: {
              id: true,
              title: true,
              date: true,
              record: { select: { id: true } },
            },
          })
        : [];

      const remaining = [...existingItems];
      let created = 0;
      let updated = 0;
      let retained = 0;

      for (const [index, lesson] of lessons.entries()) {
        const match = review.matches[index] ?? null;
        // A document without times still produces a timetable: the lesson sits
        // in the standard teaching block instead of showing an empty time.
        const isoDate = lesson.date!;
        const fallback = defaultLessonWindow(isoDate, lesson.isAssessment);
        const timedLesson = {
          ...lesson,
          startMinutes: lesson.startMinutes ?? fallback.startMinutes,
          endMinutes: lesson.endMinutes ?? fallback.endMinutes,
        };
        const timestamps = planItemTimestamps(
          timedLesson,
          validation.data.timeZone,
        );
        const data = {
          date: new Date(`${isoDate}T00:00:00.000Z`),
          title: lesson.title,
          moduleId: match?.moduleId ?? null,
          topicId: match?.topicId ?? null,
          objectives: lesson.objectives,
          activities: lesson.activities,
          resources: lesson.resources,
          achievements: lesson.achievements,
          assignments: lesson.assignments,
          assessments: lesson.assessments,
          isAssessment: lesson.isAssessment,
          startMinutes: timedLesson.startMinutes,
          endMinutes: timedLesson.endMinutes,
          timeZone: validation.data.timeZone,
          startsAtUtc: timestamps.startsAtUtc,
          endsAtUtc: timestamps.endsAtUtc,
        };

        const matchIndex = matchExistingSchedule(
          lesson,
          remaining.map((item) => ({
            id: item.id,
            title: item.title,
            date: item.date.toISOString().slice(0, 10),
          })),
        );

        if (matchIndex === -1) {
          await tx.teachingPlanItem.create({
            data: { ...data, planId: plan.id, status: "PLANNED" },
          });
          created += 1;
          continue;
        }

        const [existing] = remaining.splice(matchIndex, 1);
        await tx.teachingPlanItem.update({
          where: { id: existing!.id },
          data,
        });
        updated += 1;
      }

      // Lessons dropped from the revision are removed unless they were already
      // delivered and have a delivery record.
      let removed = 0;
      for (const item of remaining) {
        if (item.record) {
          retained += 1;
          continue;
        }

        await tx.teachingPlanItem.delete({ where: { id: item.id } });
        removed += 1;
      }

      // A published plan belongs to one upload at a time, so the revision takes
      // over the link and the superseded upload keeps its history without it.
      await tx.lessonPlanUpload.updateMany({
        where: { planId: plan.id, id: { not: uploadId } },
        data: { planId: null },
      });

      await tx.lessonPlanUpload.update({
        where: { id: uploadId },
        data: {
          status: LessonPlanStatus.PUBLISHED,
          publishedAt: new Date(),
          planId: plan.id,
          weekStart: new Date(`${weekStart}T00:00:00.000Z`),
          timeZone: validation.data.timeZone,
          extractedJson: review as unknown as Prisma.InputJsonValue,
          errorMessage: null,
        },
      });

      await tx.lessonPlanUpload.updateMany({
        where: {
          cohortId: upload.cohortId ?? undefined,
          status: LessonPlanStatus.PUBLISHED,
          id: { not: uploadId },
        },
        data: { status: LessonPlanStatus.SUPERSEDED },
      });

      return { planId: plan.id, created, updated, removed, retained };
    });

    await notifyPlanPublished(result.planId);

    return NextResponse.json({
      message:
        "Calendar published to the instructor, student and administrator views.",
      ...result,
    });
  } catch (error) {
    console.error("Lesson plan publish error:", error);
    return NextResponse.json(
      { message: "Unable to publish the calendar. Nothing was changed." },
      { status: 500 },
    );
  }
}
