import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { canManageStudentAccounts } from "@/src/lib/student-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

const updateSchema = z
  .object({
    firstName: z.string().trim().min(2).max(50).optional(),
    lastName: z.string().trim().min(2).max(50).optional(),
    email: z.string().trim().max(254).email().transform((value) => value.toLowerCase()).optional(),
    studentCode: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.")
      .transform((value) => value.toUpperCase())
      .optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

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

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = updateSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the student information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { studentId } = await params;
  const updates = validation.data;
  const canManage = canManageStudentAccounts(session.user.role);
  const hubFilter = await activeHubFilter(session);
  const isOwnStudent =
    session.user.role === UserRole.STUDENT &&
    (await prisma.student.findFirst({
      where: { id: studentId, userId: session.user.id, user: hubFilter },
      select: { id: true },
    }));

  if (!canManage && !isOwnStudent) {
    return NextResponse.json(
      { message: "You are not allowed to update this student account." },
      { status: 403 },
    );
  }

  if (
    !canManage &&
    (updates.studentCode !== undefined || updates.isActive !== undefined)
  ) {
    return NextResponse.json(
      { message: "Students can update only their name and email address." },
      { status: 403 },
    );
  }

  try {
    const target = await prisma.student.findFirst({
      where: { id: studentId, user: hubFilter },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json(
        { message: "Student account not found." },
        { status: 404 },
      );
    }

    const updated = await prisma.student.update({
      where: { id: target.id },
      data: {
        ...(updates.studentCode !== undefined
          ? { studentCode: updates.studentCode }
          : {}),
        user: {
          update: {
            ...(updates.firstName !== undefined
              ? { firstName: updates.firstName }
              : {}),
            ...(updates.lastName !== undefined
              ? { lastName: updates.lastName }
              : {}),
            ...(updates.email !== undefined ? { email: updates.email } : {}),
            ...(updates.isActive !== undefined
              ? { isActive: updates.isActive }
              : {}),
          },
        },
      },
      select: {
        id: true,
        studentCode: true,
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            isActive: true,
          },
        },
      },
    });

    return NextResponse.json({
      message: "Student account updated successfully.",
      student: updated,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That email address or student number is already in use." },
        { status: 409 },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Student account not found." },
        { status: 404 },
      );
    }

    console.error("Student update error:", error);
    return NextResponse.json(
      { message: "Unable to update the student account." },
      { status: 500 },
    );
  }
}
