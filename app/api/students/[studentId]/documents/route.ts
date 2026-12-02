import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  canAccessStudentRecord,
  canWriteStudentRecord,
} from "@/src/lib/student-record-access";
import {
  MAX_STUDENT_DOCUMENT_BYTES,
  inspectStudentDocument,
  storeStudentDocument,
} from "@/src/lib/student-document-storage";
import { recordAudit } from "@/src/lib/audit-log";
import { activeHubId } from "@/src/lib/hub-access";

export const dynamic = "force-dynamic";

const categories = ["DOCUMENT", "CERTIFICATE", "REPORT", "TRANSCRIPT", "SUPPORT"];

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ studentId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const { studentId } = await params;
  const allowed = await canAccessStudentRecord(
    { id: session.user.id, role: session.user.role },
    studentId,
    await activeHubId(session),
  );

  if (!allowed) {
    return NextResponse.json(
      { message: "You are not allowed to view this student folder." },
      { status: 403 },
    );
  }

  try {
    const documents = await prisma.studentDocument.findMany({
      where: { studentId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        category: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      { documents },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Student document list error:", error);
    return NextResponse.json(
      { message: "Unable to load student documents." },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ studentId: string }> },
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
      { message: "You are not allowed to add documents to this folder." },
      { status: 403 },
    );
  }

  const { studentId } = await params;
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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "Upload a document with its title." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  const title = String(formData.get("title") ?? "").trim();
  const categoryInput = String(formData.get("category") ?? "DOCUMENT");
  const category = categories.includes(categoryInput) ? categoryInput : "DOCUMENT";

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { message: "Choose a document to upload." },
      { status: 400 },
    );
  }

  if (file.size > MAX_STUDENT_DOCUMENT_BYTES) {
    return NextResponse.json(
      { message: "Documents must be 15 MB or smaller." },
      { status: 400 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectStudentDocument(file.name, bytes);

  if (!inspected) {
    return NextResponse.json(
      {
        message:
          "Use a PDF, DOCX, ZIP, PNG, JPG or TXT document so the file can be verified.",
      },
      { status: 400 },
    );
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, studentCode: true },
  });

  if (!student) {
    return NextResponse.json({ message: "Student not found." }, { status: 404 });
  }

  try {
    const stored = await storeStudentDocument(inspected.extension, bytes);
    const document = await prisma.studentDocument.create({
      data: {
        studentId,
        title: title || file.name,
        category,
        fileName: file.name,
        storageKey: stored.storageKey,
        mimeType: inspected.mimeType,
        sizeBytes: bytes.byteLength,
        uploadedById: session.user.id,
      },
      select: { id: true, title: true, category: true, createdAt: true },
    });

    await recordAudit(session.user, {
      action: "STUDENT_DOCUMENT_ADDED",
      entityType: "StudentDocument",
      entityId: document.id,
      summary: `Added "${document.title}" to ${student.studentCode}'s folder.`,
    });

    return NextResponse.json(
      { message: "Document added to the student folder.", document },
      { status: 201 },
    );
  } catch (error) {
    console.error("Student document upload error:", error);
    return NextResponse.json(
      { message: "Unable to save the document." },
      { status: 500 },
    );
  }
}
