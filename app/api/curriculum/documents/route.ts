import { createHash } from "node:crypto";
import { unlink } from "node:fs/promises";
import { NextResponse } from "next/server";
import { CurriculumDocumentStatus } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  inspectCurriculumDocument,
  MAX_CURRICULUM_DOCUMENT_BYTES,
  storeCurriculumDocument,
} from "@/src/lib/curriculum-document-storage";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubFilter } from "@/src/lib/hub-access";

export async function GET() {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  try {
    const documents = await prisma.curriculumDocument.findMany({
      where: { uploadedBy: await activeHubFilter(authorization.session) },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        createdAt: true,
        extractedAt: true,
        curriculum: { select: { id: true, name: true, code: true } },
        uploadedBy: {
          select: { firstName: true, lastName: true, email: true },
        },
      },
    });

    return NextResponse.json(documents);
  } catch (error) {
    console.error("Curriculum document list error:", error);
    return NextResponse.json(
      { message: "Unable to load curriculum documents." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "Upload a valid PDF or Word document." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { message: "Choose a PDF or Word document to upload." },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { message: "The selected file is empty." },
      { status: 400 },
    );
  }

  if (file.size > MAX_CURRICULUM_DOCUMENT_BYTES) {
    return NextResponse.json(
      { message: "The maximum curriculum document size is 50 MB." },
      { status: 413 },
    );
  }

  const originalName = file.name
    .replaceAll("\\", "/")
    .split("/")
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);

  if (!originalName) {
    return NextResponse.json(
      { message: "The uploaded file must have a valid name." },
      { status: 400 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectCurriculumDocument(originalName, bytes);
  if (!inspected) {
    return NextResponse.json(
      {
        message:
          "The file must be a valid PDF or DOCX Word document. Other formats are not supported yet.",
      },
      { status: 415 },
    );
  }

  let storedFilePath: string | undefined;
  try {
    const storedFile = await storeCurriculumDocument(
      inspected.extension,
      bytes,
    );
    storedFilePath = storedFile.filePath;

    const document = await prisma.curriculumDocument.create({
      data: {
        originalName,
        storageKey: storedFile.storageKey,
        mimeType: inspected.mimeType,
        sizeBytes: file.size,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        status: CurriculumDocumentStatus.UPLOADED,
        uploadedById: authorization.session.user.id,
      },
      select: {
        id: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        message:
          "Curriculum document uploaded. AI analysis has not started yet.",
        document,
      },
      { status: 201 },
    );
  } catch (error) {
    if (storedFilePath) {
      await unlink(storedFilePath).catch((cleanupError: unknown) => {
        console.error(
          "Unable to remove curriculum upload after failed save:",
          cleanupError,
        );
      });
    }

    console.error("Curriculum document upload error:", error);
    return NextResponse.json(
      { message: "Unable to save the curriculum document." },
      { status: 500 },
    );
  }
}
