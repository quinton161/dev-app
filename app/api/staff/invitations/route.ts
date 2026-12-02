import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { activeHubFilter, activeHubId } from "@/src/lib/hub-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  INVITATION_TTL_MS,
  generateToken,
  hashToken,
} from "@/src/lib/registration";

const invitationRoles = [
  UserRole.INSTRUCTOR,
  UserRole.STUDENT,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
] as const;

const inviteSchema = z
  .object({
    role: z.enum(invitationRoles),
    email: z
      .string()
      .trim()
      .max(254)
      .email()
      .transform((value) => value.toLowerCase())
      .optional()
      .or(z.literal("").transform(() => undefined)),
    employeeCode: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.")
      .transform((value) => value.toUpperCase())
      .optional()
      .or(z.literal("").transform(() => undefined)),
    note: z
      .string()
      .trim()
      .max(200)
      .optional()
      .or(z.literal("").transform(() => undefined)),
  })
  .strict();

function canInvite(actor: UserRole, role: UserRole) {
  if (actor === UserRole.SUPER_ADMIN) {
    return role !== UserRole.SUPER_ADMIN;
  }

  if (actor === UserRole.ADMIN) {
    return role === UserRole.INSTRUCTOR || role === UserRole.STUDENT;
  }

  return false;
}

export async function GET() {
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
      { message: "You are not allowed to view invitations." },
      { status: 403 },
    );
  }

  try {
    const invitations = await prisma.registrationInvitation.findMany({
      where: await activeHubFilter(session),
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
        createdBy: { select: { firstName: true, lastName: true } },
      },
    });

    return NextResponse.json({
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt.toISOString(),
        acceptedAt: invitation.acceptedAt?.toISOString() ?? null,
        createdAt: invitation.createdAt.toISOString(),
        createdBy: `${invitation.createdBy.firstName} ${invitation.createdBy.lastName}`.trim(),
      })),
    });
  } catch (error) {
    console.error("Invitation list error:", error);
    return NextResponse.json(
      { message: "Unable to load invitations." },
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

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = inviteSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the invitation details.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = validation.data;

  if (!canInvite(session.user.role, data.role)) {
    return NextResponse.json(
      { message: "You are not allowed to issue that invitation." },
      { status: 403 },
    );
  }

  if (data.role === UserRole.INSTRUCTOR && !data.employeeCode) {
    return NextResponse.json(
      {
        message: "An employee number is required to invite an instructor.",
        errors: { employeeCode: ["Enter the instructor's employee number."] },
      },
      { status: 400 },
    );
  }

  const hubId = await activeHubId(session);
  if (!hubId) {
    return NextResponse.json(
      { message: "Choose a hub before creating an invitation." },
      { status: 400 },
    );
  }

  try {
    if (data.employeeCode) {
      const existing = await prisma.instructor.findUnique({
        where: { employeeCode: data.employeeCode },
        select: { id: true },
      });

      if (existing) {
        return NextResponse.json(
          {
            message: "That employee number is already in use.",
            errors: { employeeCode: ["This employee number is already in use."] },
          },
          { status: 409 },
        );
      }
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

    const invitation = await prisma.registrationInvitation.create({
      data: {
        hubId,
        role: data.role,
        email: data.email ?? null,
        employeeCode:
          data.role === UserRole.INSTRUCTOR ? (data.employeeCode ?? null) : null,
        note: data.note ?? null,
        tokenHash: hashToken(token),
        expiresAt,
        createdById: session.user.id,
      },
      select: { id: true, role: true, email: true, expiresAt: true },
    });

    return NextResponse.json(
      {
        message:
          "Invitation created. Share the one-time code with the person you are inviting; it will not be shown again.",
        invitation,
        code: token,
        registerUrl: `/register?invite=${token}`,
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That invitation already exists. Try again." },
        { status: 409 },
      );
    }

    console.error("Invitation creation error:", error);
    return NextResponse.json(
      { message: "Unable to create the invitation." },
      { status: 500 },
    );
  }
}
