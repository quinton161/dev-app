import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { getCurriculumUploadDirectory } from "@/src/lib/curriculum-document-storage";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubFilter } from "@/src/lib/hub-access";

export async function GET(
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
      select: { originalName: true, storageKey: true, mimeType: true },
    });

    if (!document) {
      return NextResponse.json(
        { message: "Curriculum document not found." },
        { status: 404 },
      );
    }

    const filePath = path.join(
      getCurriculumUploadDirectory(),
      document.storageKey,
    );
    const bytes = await readFile(filePath);
    const safeName = encodeURIComponent(document.originalName);

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": document.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${safeName}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Curriculum document download error:", error);
    return NextResponse.json(
      { message: "Unable to download the curriculum document." },
      { status: 500 },
    );
  }
}
