import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "../../../auth";
import { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { activeHubFilter, activeHubId } from "@/src/lib/hub-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";

const staffRoles = [
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
] as const;

const staffFields = {
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  email: z
    .string()
    .trim()
    .max(254)
    .email()
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(12)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password must not exceed 72 UTF-8 bytes.",
    ),
};

const employeeCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(30)
  .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.");

const staffSchema = z.discriminatedUnion("role", [
  z
    .object({
      ...staffFields,
      role: z.literal(UserRole.INSTRUCTOR),
      employeeCode: employeeCodeSchema,
    })
    .strict(),
  z
    .object({
      ...staffFields,
      role: z.literal(UserRole.ADMIN),
      employeeCode: z.never().optional(),
    })
    .strict(),
  z
    .object({
      ...staffFields,
      role: z.literal(UserRole.ACADEMIC_COORDINATOR),
      employeeCode: z.never().optional(),
    })
    .strict(),
]);

const staffViewRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
];

export async function GET() {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!staffViewRoles.includes(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to view staff accounts." },
      { status: 403 },
    );
  }

  try {
    const staff = await prisma.user.findMany({
      where: {
        role: { in: [...staffRoles] },
        ...(await activeHubFilter(session)),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        instructor: { select: { employeeCode: true } },
      },
    });

    return NextResponse.json(staff);
  } catch (error) {
    console.error("Staff list error:", error);
    return NextResponse.json(
      { message: "Unable to load staff accounts." },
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

  if (
    session.user.role !== UserRole.SUPER_ADMIN &&
    session.user.role !== UserRole.ADMIN
  ) {
    return NextResponse.json(
      { message: "You are not allowed to create staff accounts." },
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

  const validation = staffSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the staff information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = validation.data;

  if (
    session.user.role === UserRole.ADMIN &&
    data.role !== UserRole.INSTRUCTOR
  ) {
    return NextResponse.json(
      { message: "Admins can create instructor accounts only." },
      { status: 403 },
    );
  }

  try {
    const hubId = await activeHubId(session);
    if (!hubId) {
      return NextResponse.json(
        { message: "Choose a hub before creating a staff account." },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await prisma.user.create({
      data: {
        hubId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        passwordHash,
        mustChangePassword: true,
        role: data.role,
        ...(data.role === UserRole.INSTRUCTOR
          ? {
              instructor: {
                create: { employeeCode: data.employeeCode },
              },
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        instructor: { select: { employeeCode: true } },
      },
    });

    return NextResponse.json(
      {
        message:
          "Staff account created. The user must change the temporary password at first sign-in.",
        user,
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That email address or employee number is already in use." },
        { status: 409 },
      );
    }

    console.error("Staff account creation error:", error);
    return NextResponse.json(
      { message: "Unable to create staff account." },
      { status: 500 },
    );
  }
}
