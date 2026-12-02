import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { CurriculumDocumentStatus, Prisma } from "@/src/generated/prisma/client";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { getCurriculumUploadDirectory } from "@/src/lib/curriculum-document-storage";
import {
  CurriculumDocumentTextError,
  curriculumExtractionPrompt,
  validateEditableCurriculumDraft,
  extractCurriculumText,
  validateCurriculumDraft,
} from "@/src/lib/curriculum-extraction";
import {
  getGeminiConfiguration,
  readGeminiText,
  requestGeminiContent,
} from "@/src/lib/gemini";
import { activeHubFilter } from "@/src/lib/hub-access";

type RouteContext = { params: Promise<{ documentId: string }> };
const staleAnalysisMilliseconds = 10 * 60 * 1_000;

class GeminiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GeminiRequestError";
  }
}

export async function POST(_request: Request, { params }: RouteContext) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const configuration = getGeminiConfiguration();
  if (!configuration.configured) {
    const message =
      configuration.reason === "missing-key"
        ? "GEMINI_API_KEY is not configured. Add it to .env to enable AI extraction."
        : "GEMINI_MODEL contains an invalid model name.";
    return NextResponse.json({ message }, { status: 503 });
  }

  const { documentId } = await params;
  let claimedForAnalysis = false;

  try {
    const document = await prisma.curriculumDocument.findFirst({
      where: {
        id: documentId,
        uploadedBy: await activeHubFilter(authorization.session),
      },
      select: {
        id: true,
        storageKey: true,
        mimeType: true,
        sha256: true,
        status: true,
      },
    });

    if (!document) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 },
      );
    }

    const claim = await prisma.curriculumDocument.updateMany({
      where: {
        id: documentId,
        OR: [
          {
            status: {
              in: [
                CurriculumDocumentStatus.UPLOADED,
                CurriculumDocumentStatus.ANALYSIS_FAILED,
              ],
            },
          },
          {
            status: CurriculumDocumentStatus.ANALYZING,
            updatedAt: {
              lt: new Date(Date.now() - staleAnalysisMilliseconds),
            },
          },
        ],
      },
      data: { status: CurriculumDocumentStatus.ANALYZING },
    });

    if (claim.count === 0) {
      const current = await prisma.curriculumDocument.findUnique({
        where: { id: documentId },
        select: { status: true },
      });
      if (!current) {
        return NextResponse.json(
          { message: "Document not found." },
          { status: 404 },
        );
      }

      const message =
        current.status === CurriculumDocumentStatus.DRAFT_READY
          ? "This document already has an editable draft. Edit or save that draft instead of generating another one."
          : current.status === CurriculumDocumentStatus.ANALYZING
            ? "This document is already being analyzed."
            : "This document cannot be analyzed in its current state.";
      return NextResponse.json({ message }, { status: 409 });
    }
    claimedForAnalysis = true;

    const uploadDirectory = getCurriculumUploadDirectory();
    const filePath = path.resolve(uploadDirectory, document.storageKey);
    if (path.dirname(filePath) !== path.resolve(uploadDirectory)) {
      throw new Error("Stored curriculum document path is invalid.");
    }

    const bytes = await readFile(filePath);
    const actualHash = createHash("sha256").update(bytes).digest("hex");
    if (actualHash !== document.sha256) {
      throw new Error("Stored curriculum document checksum does not match.");
    }

    const sourceText = await extractCurriculumText(document.mimeType, bytes);
    const geminiResponse = await requestGeminiContent(
      configuration.apiKey,
      configuration.model,
      {
        contents: [{ parts: [{ text: curriculumExtractionPrompt(sourceText) }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      },
    );

    if (!geminiResponse.ok) {
      console.error("Gemini curriculum extraction request failed:", {
        status: geminiResponse.status,
        model: configuration.model,
      });
      throw new GeminiRequestError(
        "Gemini could not analyze this document. Check the rotated API key, model, quota, and try again.",
        502,
      );
    }

    const rawText = await readGeminiText(geminiResponse);
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new GeminiRequestError(
        "Gemini returned an unreadable draft. The document remains unchanged; please retry.",
        502,
      );
    }

    const validation = validateCurriculumDraft(parsed, sourceText);
    if (!validation.success) {
      console.error("Gemini curriculum extraction output was rejected:", {
        issues: validation.issues.slice(0, 20),
      });
      throw new GeminiRequestError(
        "Gemini's response did not match the source or required curriculum structure. Check the document text and retry.",
        502,
      );
    }

    const updated = await prisma.curriculumDocument.update({
      where: { id: documentId },
      data: {
        status: CurriculumDocumentStatus.DRAFT_READY,
        extractedAt: new Date(),
        extractedJson: validation.data as Prisma.InputJsonValue,
      },
      select: { id: true, extractedAt: true },
    });

    return NextResponse.json({
      message: "Curriculum draft is ready for review and editing.",
      documentId: updated.id,
      extractedAt: updated.extractedAt,
      extraction: validation.data,
    });
  } catch (error) {
    if (claimedForAnalysis) {
      try {
        await prisma.curriculumDocument.updateMany({
          where: {
            id: documentId,
            status: CurriculumDocumentStatus.ANALYZING,
          },
          data: { status: CurriculumDocumentStatus.ANALYSIS_FAILED },
        });
      } catch (statusError) {
        console.error("Unable to mark curriculum analysis as failed:", statusError);
      }
    }

    if (error instanceof CurriculumDocumentTextError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }

    if (error instanceof GeminiRequestError) {
      return NextResponse.json(
        { message: error.message },
        { status: error.status },
      );
    }

    if (error instanceof Error && error.name === "TimeoutError") {
      return NextResponse.json(
        { message: "Gemini took too long to analyze the document. Please retry." },
        { status: 504 },
      );
    }

    console.error("Curriculum extraction failed.", error);
    return NextResponse.json(
      { message: "Unable to extract curriculum from the document." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Draft must be valid JSON." },
      { status: 400 },
    );
  }

  const parsed = validateEditableCurriculumDraft(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        message:
          "Draft does not match the curriculum structure. Check required fields, module numbering, and field limits.",
        issues: parsed.issues,
      },
      { status: 400 },
    );
  }

  const { documentId } = await params;
  try {
    const updated = await prisma.curriculumDocument.updateMany({
      where: {
        id: documentId,
        status: CurriculumDocumentStatus.DRAFT_READY,
      },
      data: { extractedJson: parsed.data as Prisma.InputJsonValue },
    });

    if (updated.count === 0) {
      const document = await prisma.curriculumDocument.findUnique({
        where: { id: documentId },
        select: { id: true, status: true },
      });
      return NextResponse.json(
        {
          message: document
            ? "This document does not have a saved review draft."
            : "Document not found.",
        },
        { status: document ? 409 : 404 },
      );
    }

    return NextResponse.json({ message: "Curriculum draft saved." });
  } catch (error) {
    console.error("Curriculum draft save failed.", error);
    return NextResponse.json(
      { message: "Unable to save the curriculum draft." },
      { status: 500 },
    );
  }
}
