import { unlink } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { getCurriculumUploadDirectory } from "@/src/lib/curriculum-document-storage";
import { activeHubFilter } from "@/src/lib/hub-access";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ documentId: string }> },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { documentId } = await params;
  try {
    const document = await prisma.curriculumDocument.findFirst({
      where: {
        id: documentId,
        uploadedBy: await activeHubFilter(authorization.session),
      },
      select: { id: true, storageKey: true },
    });

    if (!document) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 },
      );
    }

    await prisma.curriculumDocument.delete({ where: { id: documentId } });

    const filePath = path.join(
      getCurriculumUploadDirectory(),
      document.storageKey,
    );
    await unlink(filePath).catch((cleanupError: unknown) => {
      console.error("Unable to remove curriculum upload:", cleanupError);
    });

    return NextResponse.json({ message: "Document deleted successfully." });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 },
      );
    }
    console.error("Curriculum document deletion error:", error);
    return NextResponse.json(
      { message: "Unable to delete the document." },
      { status: 500 },
    );
  }
}