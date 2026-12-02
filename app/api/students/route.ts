import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "../../../auth";
import { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  canManageStudentAccounts,
  studentRegistrationRoles,
} from "@/src/lib/student-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter, activeHubId } from "@/src/lib/hub-access";

const studentSchema = z.object({
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  email: z
    .string()
    .trim()
    .max(254)
    .email()
    .transform((value) => value.toLowerCase()),
  studentCode: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.")
    .transform((value) => value.toUpperCase()),
  password: z
    .string()
    .min(12)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password must not exceed 72 UTF-8 bytes.",
    ),
});

export async function GET() {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!canManageStudentAccounts(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to view student records." },
      { status: 403 },
    );
  }

  try {
    const students = await prisma.student.findMany({
      where: { user: await activeHubFilter(session) },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        studentCode: true,
        createdAt: true,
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

    return NextResponse.json(students);
  } catch (error) {
    console.error("Student list error:", error);

    return NextResponse.json(
      { message: "Unable to load student records." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!studentRegistrationRoles.includes(session.user.role)) {
    return NextResponse.json(
      { message: "Only administrators can register students." },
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

  const validation = studentSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the information you entered.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { firstName, lastName, email, studentCode, password } =
    validation.data;

  try {
    const hubId = await activeHubId(session);
    if (!hubId) {
      return NextResponse.json(
        { message: "Choose a hub before registering a student." },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const student = await prisma.student.create({
      data: {
        studentCode,
        user: {
          create: {
            hubId,
            firstName,
            lastName,
            email,
            passwordHash,
            mustChangePassword: true,
            role: UserRole.STUDENT,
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
          },
        },
      },
    });

    return NextResponse.json(
      { message: "Student registered successfully.", student },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          message:
            "That email address or student number is already registered.",
        },
        { status: 409 },
      );
    }

    console.error("Student registration error:", error);

    return NextResponse.json(
      { message: "Unable to register student. Please try again." },
      { status: 500 },
    );
  }
}
