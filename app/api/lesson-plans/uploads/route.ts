import { createHash } from "node:crypto";
import { unlink } from "node:fs/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import { LessonPlanStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  canManageLessonPlanCohort,
  requireLessonPlanStaff,
} from "@/src/lib/lesson-plan-access";
import { activeHubFilter } from "@/src/lib/hub-access";
import {
  MAX_LESSON_PLAN_BYTES,
  inspectLessonPlan,
  resolveLessonPlanPath,
  storeLessonPlan,
} from "@/src/lib/lesson-plan-storage";
import { isValidTimeZone } from "@/src/lib/time-zone";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function GET(request: Request) {
  const authorization = await requireLessonPlanStaff();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { session } = authorization;
  const cohortId = new URL(request.url).searchParams.get("cohortId");

  try {
    const uploads = await prisma.lessonPlanUpload.findMany({
      where: {
        ...(cohortId ? { cohortId } : {}),
        ...(session.user.role === UserRole.INSTRUCTOR
          ? {
              OR: [
                { uploadedById: session.user.id },
                { cohort: { instructor: { userId: session.user.id } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        originalName: true,
        status: true,
        version: true,
        weekStart: true,
        timeZone: true,
        createdAt: true,
        extractedAt: true,
        publishedAt: true,
        errorMessage: true,
        planId: true,
        cohort: { select: { id: true, name: true, code: true } },
        curriculum: { select: { id: true, name: true, code: true } },
        uploadedBy: { select: { firstName: true, lastName: true } },
      },
    });

    return NextResponse.json({
      uploads: uploads.map((upload) => ({
        ...upload,
        weekStart: upload.weekStart?.toISOString().slice(0, 10) ?? null,
        createdAt: upload.createdAt.toISOString(),
        extractedAt: upload.extractedAt?.toISOString() ?? null,
        publishedAt: upload.publishedAt?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    console.error("Lesson plan list error:", error);
    return NextResponse.json(
      { message: "Unable to load lesson plan uploads." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireLessonPlanStaff();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { session } = authorization;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "Upload the lesson plan as a form submission." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  const cohortId = String(formData.get("cohortId") ?? "").trim();
  const curriculumId = String(formData.get("curriculumId") ?? "").trim();
  const rawWeekStart = String(formData.get("weekStart") ?? "").trim();
  const rawTimeZone = String(formData.get("timeZone") ?? "").trim();

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { message: "Choose a PDF, DOCX, TXT or Markdown lesson plan to upload." },
      { status: 400 },
    );
  }

  if (!cohortId || !curriculumId) {
    return NextResponse.json(
      { message: "Choose the cohort and curriculum this plan belongs to." },
      { status: 400 },
    );
  }

  const weekStart = rawWeekStart
    ? isoDate.safeParse(rawWeekStart)
    : { success: true as const, data: null };

  if (!weekStart.success) {
    return NextResponse.json(
      { message: "The teaching week must be a date in YYYY-MM-DD form." },
      { status: 400 },
    );
  }

  if (weekStart.data) {
    const parsed = new Date(`${weekStart.data}T00:00:00.000Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== weekStart.data ||
      parsed.getUTCDay() !== 1
    ) {
      return NextResponse.json(
        { message: "The teaching week must start on a Monday." },
        { status: 400 },
      );
    }
  }

  if (rawTimeZone && !isValidTimeZone(rawTimeZone)) {
    return NextResponse.json(
      { message: "Choose a valid IANA time zone." },
      { status: 400 },
    );
  }

  if (file.size > MAX_LESSON_PLAN_BYTES) {
    return NextResponse.json(
      { message: "Lesson plans must be 20 MB or smaller." },
      { status: 413 },
    );
  }

  if (!(await canManageLessonPlanCohort(session, cohortId))) {
    return NextResponse.json(
      { message: "You can only upload plans for cohorts assigned to you." },
      { status: 403 },
    );
  }

  try {
    const hubFilter = await activeHubFilter(session);
    const [cohort, curriculum] = await Promise.all([
      prisma.cohort.findFirst({
        where: { id: cohortId, ...hubFilter },
        select: { id: true, hubId: true, instructorId: true, timeZone: true },
      }),
      prisma.curriculum.findFirst({
        where: { id: curriculumId, ...hubFilter },
        select: { id: true, hubId: true, isActive: true },
      }),
    ]);

    if (!cohort) {
      return NextResponse.json(
        { message: "Cohort not found." },
        { status: 404 },
      );
    }

    if (!curriculum || !curriculum.isActive) {
      return NextResponse.json(
        { message: "Choose an active curriculum to match this plan against." },
        { status: 400 },
      );
    }
    if (curriculum.hubId !== cohort.hubId) {
      return NextResponse.json(
        { message: "Choose a curriculum from the cohort's hub." },
        { status: 400 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const inspected = inspectLessonPlan(file.name, bytes);

    if (!inspected) {
      return NextResponse.json(
        {
          message:
            "That file is not a supported lesson plan. Upload a PDF, DOCX, TXT or Markdown document.",
        },
        { status: 415 },
      );
    }

    const sha256 = createHash("sha256").update(bytes).digest("hex");

    const duplicate = await prisma.lessonPlanUpload.findFirst({
      where: {
        cohortId,
        sha256,
        status: { not: LessonPlanStatus.FAILED },
      },
      select: { id: true },
    });

    if (duplicate) {
      return NextResponse.json(
        {
          message:
            "This exact document has already been uploaded for this cohort. Upload the revised plan instead.",
        },
        { status: 409 },
      );
    }

    const [previousPublished, versionCount] = await Promise.all([
      prisma.lessonPlanUpload.findFirst({
        where: { cohortId, status: LessonPlanStatus.PUBLISHED, planId: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      }),
      prisma.lessonPlanUpload.count({ where: { cohortId } }),
    ]);

    const stored = await storeLessonPlan(inspected.extension, bytes);

    try {
      const upload = await prisma.lessonPlanUpload.create({
        data: {
          originalName: file.name.slice(0, 200),
          storageKey: stored.storageKey,
          mimeType: inspected.mimeType,
          sizeBytes: bytes.byteLength,
          sha256,
          status: LessonPlanStatus.UPLOADED,
          version: versionCount + 1,
          cohortId,
          curriculumId,
          instructorId: cohort.instructorId,
          uploadedById: session.user.id,
          weekStart: weekStart.data
            ? new Date(`${weekStart.data}T00:00:00.000Z`)
            : null,
          timeZone: rawTimeZone || cohort.timeZone,
          previousUploadId: previousPublished?.id ?? null,
        },
        select: {
          id: true,
          originalName: true,
          version: true,
          status: true,
          cohortId: true,
          curriculumId: true,
          timeZone: true,
          weekStart: true,
          createdAt: true,
        },
      });

      return NextResponse.json(
        {
          message:
            "Lesson plan uploaded. Analysing the document now; this can take up to a minute.",
          upload,
        },
        { status: 201 },
      );
    } catch (error) {
      await unlink(resolveLessonPlanPath(stored.storageKey)).catch(
        (cleanupError: unknown) => {
          console.error("Unable to remove orphaned lesson plan:", cleanupError);
        },
      );
      throw error;
    }
  } catch (error) {
    console.error("Lesson plan upload error:", error);
    return NextResponse.json(
      { message: "Unable to store the lesson plan. Please try again." },
      { status: 500 },
    );
  }
}
