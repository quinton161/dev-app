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
import { activeHubId } from "@/src/lib/hub-access";

const openSchema = z.object({
  reason: z.string().trim().min(5).max(2000),
  action: z.string().trim().max(2000).optional(),
});

const resolveSchema = z.object({
  interventionId: z.string().trim().min(1),
  outcome: z.string().trim().min(3).max(2000),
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
      { message: "You are not allowed to record interventions." },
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

  const validation = openSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Describe the concern before opening a support record." },
      { status: 400 },
    );
  }

  try {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, studentCode: true },
    });

    if (!student) {
      return NextResponse.json({ message: "Student not found." }, { status: 404 });
    }

    const intervention = await prisma.academicIntervention.create({
      data: {
        studentId,
        openedById: session.user.id,
        reason: validation.data.reason,
        action: validation.data.action || null,
        status: "OPEN",
      },
      select: { id: true, reason: true, status: true, createdAt: true },
    });

    await recordAudit(session.user, {
      action: "INTERVENTION_OPENED",
      entityType: "AcademicIntervention",
      entityId: intervention.id,
      summary: `Opened a support record for ${student.studentCode}.`,
      metadata: { reason: validation.data.reason },
    });

    return NextResponse.json(
      { message: "Support record opened.", intervention },
      { status: 201 },
    );
  } catch (error) {
    console.error("Intervention open error:", error);
    return NextResponse.json(
      { message: "Unable to open the support record." },
      { status: 500 },
    );
  }
}

export async function PATCH(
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
      { message: "You are not allowed to update interventions." },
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

  const validation = resolveSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Record the outcome before closing the support record." },
      { status: 400 },
    );
  }

  try {
    const intervention = await prisma.academicIntervention.findFirst({
      where: { id: validation.data.interventionId, studentId },
      select: { id: true },
    });

    if (!intervention) {
      return NextResponse.json(
        { message: "Support record not found." },
        { status: 404 },
      );
    }

    await prisma.academicIntervention.update({
      where: { id: intervention.id },
      data: {
        status: "RESOLVED",
        outcome: validation.data.outcome,
        resolvedAt: new Date(),
      },
    });

    await recordAudit(session.user, {
      action: "INTERVENTION_RESOLVED",
      entityType: "AcademicIntervention",
      entityId: intervention.id,
      summary: "Closed a student support record.",
      metadata: { outcome: validation.data.outcome },
    });

    return NextResponse.json({ message: "Support record closed." });
  } catch (error) {
    console.error("Intervention resolve error:", error);
    return NextResponse.json(
      { message: "Unable to close the support record." },
      { status: 500 },
    );
  }
}
