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
  parseStoredReview,
  plannedLessonSchema,
} from "@/src/lib/lesson-plan-draft";
import { assembleReview } from "@/src/lib/lesson-plan-review";
import { isValidTimeZone } from "@/src/lib/time-zone";

const saveSchema = z.strictObject({
  lessons: z.array(plannedLessonSchema).min(1).max(300),
  weekStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  timeZone: z.string().trim().min(1).max(64),
  notes: z.array(z.string().trim().max(300)).max(20).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ uploadId: string }> },
) {
  const authorization = await requireLessonPlanStaff();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { uploadId } = await params;
  const upload = await uploadForSession(uploadId, authorization.session);

  if (!upload) {
    return NextResponse.json(
      { message: "Lesson plan upload not found." },
      { status: 404 },
    );
  }

  if (upload.status !== LessonPlanStatus.REVIEW_READY) {
    return NextResponse.json(
      {
        message:
          upload.status === LessonPlanStatus.EXTRACTING
            ? "This lesson plan is still being analysed."
            : "Only a plan that is ready for review can be edited.",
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

  const validation = saveSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Check the lessons before saving. Every lesson needs a title.",
        issues: validation.error.issues.slice(0, 20),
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

  const stored = parseStoredReview(upload.extractedJson);
  if (!stored || !upload.cohort) {
    return NextResponse.json(
      { message: "Analyse this lesson plan again before editing it." },
      { status: 409 },
    );
  }

  try {
    const review = await assembleReview({
      cohort: { id: upload.cohort.id, name: upload.cohort.name },
      curriculumId: upload.curriculumId,
      instructorId: upload.instructorId,
      previousPlanId: upload.previousUpload?.planId ?? null,
      lessons: validation.data.lessons,
      draft: stored.draft,
      weekStart: validation.data.weekStart,
      timeZone: validation.data.timeZone,
      assumedWeekStart: stored.assumedWeekStart,
      assumedTimeZone: false,
      notes: validation.data.notes ?? stored.notes,
    });

    await prisma.lessonPlanUpload.update({
      where: { id: uploadId },
      data: {
        weekStart: validation.data.weekStart
          ? new Date(`${validation.data.weekStart}T00:00:00.000Z`)
          : null,
        timeZone: validation.data.timeZone,
        extractedJson: review as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({ message: "Draft saved.", review });
  } catch (error) {
    console.error("Lesson plan draft save error:", error);
    return NextResponse.json(
      { message: "Unable to save this draft." },
      { status: 500 },
    );
  }
}
