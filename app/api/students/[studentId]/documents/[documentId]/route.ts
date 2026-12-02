import { NextResponse } from "next/server";
import { auth } from "../../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  canAccessStudentRecord,
  canWriteStudentRecord,
} from "@/src/lib/student-record-access";
import {
  readStudentDocument,
  removeStudentDocument,
} from "@/src/lib/student-document-storage";
import { recordAudit } from "@/src/lib/audit-log";
import { activeHubId } from "@/src/lib/hub-access";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ studentId: string; documentId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const { studentId, documentId } = await params;
  const allowed = await canAccessStudentRecord(
    { id: session.user.id, role: session.user.role },
    studentId,
    await activeHubId(session),
  );

  if (!allowed) {
    return NextResponse.json(
      { message: "You are not allowed to download this document." },
      { status: 403 },
    );
  }

  try {
    const document = await prisma.studentDocument.findFirst({
      where: { id: documentId, studentId },
      select: { fileName: true, storageKey: true, mimeType: true },
    });

    if (!document) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 },
      );
    }

    const bytes = await readStudentDocument(document.storageKey);

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": document.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Student document download error:", error);
    return NextResponse.json(
      { message: "Unable to download the document." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ studentId: string; documentId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!canWriteStudentRecord(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to remove folder documents." },
      { status: 403 },
    );
  }

  const { studentId, documentId } = await params;
  const allowed = await canAccessStudentRecord(
    { id: session.user.id, role: session.user.role },
    studentId,
    await activeHubId(session),
  );

  if (!allowed) {
    return NextResponse.json(
      { message: "This student is not in your teaching assignment." },
      { status: 403 },
    );
  }

  try {
    const document = await prisma.studentDocument.findFirst({
      where: { id: documentId, studentId },
      select: { id: true, title: true, storageKey: true },
    });

    if (!document) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 },
      );
    }

    await prisma.studentDocument.delete({ where: { id: document.id } });
    await removeStudentDocument(document.storageKey);

    await recordAudit(session.user, {
      action: "STUDENT_DOCUMENT_REMOVED",
      entityType: "StudentDocument",
      entityId: document.id,
      summary: `Removed "${document.title}" from a student folder.`,
    });

    return NextResponse.json({ message: "Document removed." });
  } catch (error) {
    console.error("Student document delete error:", error);
    return NextResponse.json(
      { message: "Unable to remove the document." },
      { status: 500 },
    );
  }
}
