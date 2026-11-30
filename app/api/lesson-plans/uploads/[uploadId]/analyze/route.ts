import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { LessonPlanStatus } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  requireLessonPlanStaff,
  uploadForSession,
} from "@/src/lib/lesson-plan-access";
import { resolveLessonPlanPath } from "@/src/lib/lesson-plan-storage";
import {
  LessonPlanTextError,
  extractLessonPlanText,
  lessonPlanExtractionPrompt,
  validateLessonPlanDraft,
} from "@/src/lib/lesson-plan-extraction";
import { buildProposedLessons } from "@/src/lib/lesson-plan-draft";
import { assembleReview } from "@/src/lib/lesson-plan-review";
import {
  getGeminiConfiguration,
  jsonGenerationConfig,
  parseGeminiJson,
  readGeminiText,
  requestGeminiContent,
} from "@/src/lib/gemini";
import { isValidTimeZone } from "@/src/lib/time-zone";

class LessonPlanAiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "LessonPlanAiError";
  }
}

function mondayOrNull(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.getUTCDay() === 1
    ? value
    : null;
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ uploadId: string }> },
) {
  const authorization = await requireLessonPlanStaff();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const configuration = getGeminiConfiguration();
  if (!configuration.configured) {
    return NextResponse.json(
      {
        message:
          configuration.reason === "missing-key"
            ? "GEMINI_API_KEY is not configured. Add it to .env to enable lesson plan analysis."
            : "GEMINI_MODEL contains an invalid model name.",
      },
      { status: 503 },
    );
  }

  const { uploadId } = await params;
  const upload = await uploadForSession(uploadId, authorization.session);

  if (!upload) {
    return NextResponse.json(
      { message: "Lesson plan upload not found." },
      { status: 404 },
    );
  }

  const claim = await prisma.lessonPlanUpload.updateMany({
    where: {
      id: uploadId,
      status: {
        in: [
          LessonPlanStatus.UPLOADED,
          LessonPlanStatus.FAILED,
          LessonPlanStatus.REVIEW_READY,
        ],
      },
    },
    data: { status: LessonPlanStatus.EXTRACTING, errorMessage: null },
  });

  if (claim.count === 0) {
    return NextResponse.json(
      {
        message:
          upload.status === LessonPlanStatus.PUBLISHED
            ? "This plan is already published. Upload a revised document to change it."
            : "This lesson plan is already being analysed.",
      },
      { status: 409 },
    );
  }

  try {
    const bytes = await readFile(resolveLessonPlanPath(upload.storageKey));
    const actualHash = createHash("sha256").update(bytes).digest("hex");
    if (actualHash !== upload.sha256) {
      throw new Error("The stored lesson plan checksum does not match.");
    }

    const sourceText = await extractLessonPlanText(upload.mimeType, bytes);

    const geminiResponse = await requestGeminiContent(
      configuration.apiKey,
      configuration.model,
      {
        contents: [
          { parts: [{ text: lessonPlanExtractionPrompt(sourceText) }] },
        ],
        generationConfig: jsonGenerationConfig(0.1),
      },
    );

    if (!geminiResponse.ok) {
      console.error("Gemini lesson plan request failed:", {
        status: geminiResponse.status,
        model: configuration.model,
      });
      throw new LessonPlanAiError(
        "Gemini could not read this lesson plan. Check the API key, model and quota, then retry.",
        502,
      );
    }

    const rawText = await readGeminiText(geminiResponse);
    const parsed = parseGeminiJson(rawText);
    if (!parsed) {
      throw new LessonPlanAiError(
        "Gemini returned an unreadable draft. The document is unchanged; please retry.",
        502,
      );
    }

    const validation = validateLessonPlanDraft(parsed, sourceText);
    if (!validation.success) {
      console.error("Gemini lesson plan output was rejected:", {
        issues: validation.issues.slice(0, 20),
      });
      throw new LessonPlanAiError(
        "The document text could not be matched to any lesson. Nothing was created; try a clearer plan or a text-based PDF.",
        422,
      );
    }

    const draft = validation.data;
    const weekStart =
      mondayOrNull(draft.weekStart) ??
      mondayOrNull(upload.weekStart?.toISOString().slice(0, 10) ?? null);
    const documentTimeZone =
      draft.timeZone && isValidTimeZone(draft.timeZone) ? draft.timeZone : null;
    const timeZone =
      documentTimeZone ??
      (upload.timeZone && isValidTimeZone(upload.timeZone)
        ? upload.timeZone
        : upload.cohort?.timeZone ?? "UTC");
    const lessons = buildProposedLessons(draft, weekStart);
    const review = await assembleReview({
      cohort: {
        id: upload.cohort!.id,
        name: upload.cohort!.name,
      },
      curriculumId: upload.curriculumId,
      instructorId: upload.instructorId,
      previousPlanId: upload.previousUpload?.planId ?? null,
      lessons,
      draft,
      weekStart,
      timeZone,
      assumedWeekStart: !mondayOrNull(draft.weekStart),
      assumedTimeZone: !documentTimeZone,
      notes: draft.notes,
    });

    await prisma.lessonPlanUpload.update({
      where: { id: uploadId },
      data: {
        status: LessonPlanStatus.REVIEW_READY,
        extractedAt: new Date(),
        weekStart: weekStart ? new Date(`${weekStart}T00:00:00.000Z`) : null,
        timeZone,
        extractedJson: review as unknown as Prisma.InputJsonValue,
        errorMessage: null,
      },
    });

    return NextResponse.json({
      message:
        "Lesson plan analysed. Review the proposed calendar before publishing.",
      review,
    });
  } catch (error) {
    const message =
      error instanceof LessonPlanTextError ||
      error instanceof LessonPlanAiError
        ? error.message
        : error instanceof Error && error.name === "TimeoutError"
          ? "Gemini took too long to read this plan. Please retry."
          : "Unable to analyse this lesson plan.";

    const status =
      error instanceof LessonPlanTextError ||
      error instanceof LessonPlanAiError
        ? error.status
        : error instanceof Error && error.name === "TimeoutError"
          ? 504
          : 500;

    if (status === 500) {
      console.error("Lesson plan analysis failed:", error);
    }

    await prisma.lessonPlanUpload
      .updateMany({
        where: { id: uploadId, status: LessonPlanStatus.EXTRACTING },
        data: {
          status: LessonPlanStatus.FAILED,
          errorMessage: message.slice(0, 300),
        },
      })
      .catch((updateError: unknown) => {
        console.error("Unable to mark lesson plan as failed:", updateError);
      });

    return NextResponse.json({ message }, { status });
  }
}
