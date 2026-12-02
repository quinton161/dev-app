import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  canAccessStudentRecord,
  canWriteStudentRecord,
} from "@/src/lib/student-record-access";
import { recordAudit } from "@/src/lib/audit-log";
import { createNotification } from "@/src/lib/notifications";
import { activeHubId } from "@/src/lib/hub-access";

const schema = z.object({
  kind: z.enum(["COMMENT", "ACHIEVEMENT", "SUPPORT"]).default("COMMENT"),
  area: z.string().trim().max(120).optional(),
  body: z.string().trim().min(5).max(4000),
});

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
      { message: "You are not allowed to add feedback to this folder." },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = schema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Write a short note before saving." },
      { status: 400 },
    );
  }

  try {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, userId: true, studentCode: true },
    });

    if (!student) {
      return NextResponse.json({ message: "Student not found." }, { status: 404 });
    }

    const feedback = await prisma.instructorFeedback.create({
      data: {
        studentId,
        authorId: session.user.id,
        kind: validation.data.kind,
        area: validation.data.area || null,
        body: validation.data.body,
      },
      select: { id: true, kind: true, body: true, createdAt: true },
    });

    await recordAudit(session.user, {
      action: "STUDENT_FEEDBACK_ADDED",
      entityType: "InstructorFeedback",
      entityId: feedback.id,
      summary: `Added ${validation.data.kind.toLowerCase()} feedback to ${student.studentCode}.`,
    });

    await createNotification({
      userId: student.userId,
      category: "ACADEMIC",
      title:
        validation.data.kind === "ACHIEVEMENT"
          ? "New achievement recorded"
          : validation.data.kind === "SUPPORT"
            ? "Support note from your instructor"
            : "New instructor feedback",
      detail: validation.data.body.slice(0, 180),
      href: "/dashboard/student/progress",
      dedupeKey: `feedback-${feedback.id}`,
      studentId,
    });

    return NextResponse.json(
      { message: "Feedback added to the student folder.", feedback },
      { status: 201 },
    );
  } catch (error) {
    console.error("Student feedback error:", error);
    return NextResponse.json(
      { message: "Unable to save the feedback." },
      { status: 500 },
    );
  }
}

export async function DELETE(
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

  const { studentId } = await params;
  const feedbackId = new URL(request.url).searchParams.get("feedbackId");

  if (!feedbackId) {
    return NextResponse.json(
      { message: "Choose the feedback entry to remove." },
      { status: 400 },
    );
  }

  try {
    const feedback = await prisma.instructorFeedback.findFirst({
      where: { id: feedbackId, studentId },
      select: { id: true, authorId: true, body: true },
    });

    if (!feedback) {
      return NextResponse.json(
        { message: "Feedback entry not found." },
        { status: 404 },
      );
    }

    const isAuthor = feedback.authorId === session.user.id;
    const isManager =
      session.user.role === "SUPER_ADMIN" || session.user.role === "ADMIN";

    if (!isAuthor && !isManager) {
      return NextResponse.json(
        { message: "Only the author or an administrator can remove this note." },
        { status: 403 },
      );
    }

    await prisma.instructorFeedback.delete({ where: { id: feedback.id } });

    await recordAudit(session.user, {
      action: "STUDENT_FEEDBACK_REMOVED",
      entityType: "InstructorFeedback",
      entityId: feedback.id,
      summary: "Removed an instructor feedback note.",
      metadata: { excerpt: feedback.body.slice(0, 120) },
    });

    return NextResponse.json({ message: "Feedback removed." });
  } catch (error) {
    console.error("Student feedback delete error:", error);
    return NextResponse.json(
      { message: "Unable to remove the feedback." },
      { status: 500 },
    );
  }
}
