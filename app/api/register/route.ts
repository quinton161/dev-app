import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@/src/generated/prisma/client";
import { RegistrationStatus, UserRole } from "@/src/generated/prisma/enums";
import { passwordSchema } from "@/src/lib/password-policy";
import { prisma } from "@/src/lib/prisma";
import { isHubId } from "@/src/lib/hubs";
import { clientIdentifier, consumeRateLimit } from "@/src/lib/rate-limit";
import {
  generateCode,
  hashToken,
  normalizePhone,
  splitFullName,
} from "@/src/lib/registration";

const optionalText = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z
      .string()
      .trim()
      .max(254)
      .email()
      .transform((value) => value.toLowerCase()),
    dialCode: z
      .string()
      .trim()
      .regex(/^\+\d{1,4}$/, "Choose a country dial code."),
    phone: z.string().trim().min(6).max(24),
    username: optionalText,
    password: passwordSchema,
    confirmPassword: z.string().optional(),
    termsAccepted: z.literal(true, {
      message: "Accept the terms and privacy policy to continue.",
    }),
    invitationCode: optionalText,
    hubId: z.string().refine(isHubId, "Choose a valid hub."),
  })
  .strict();

class InvitationUnavailable extends Error {}

async function nextStudentCode() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateCode("STU");
    const existing = await prisma.student.findUnique({
      where: { studentCode: code },
      select: { id: true },
    });

    if (!existing) {
      return code;
    }
  }

  throw new Error("Unable to allocate a student number.");
}

async function nextEmployeeCode() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateCode("INS");
    const existing = await prisma.instructor.findUnique({
      where: { employeeCode: code },
      select: { id: true },
    });

    if (!existing) {
      return code;
    }
  }

  throw new Error("Unable to allocate an employee number.");
}

export async function POST(request: Request) {
  const allowed = await consumeRateLimit({
    scope: "register",
    identifier: clientIdentifier(request),
    limit: 8,
    windowMs: 60 * 60 * 1000,
  });

  if (!allowed) {
    return NextResponse.json(
      { message: "Too many registration attempts. Please try again later." },
      { status: 429 },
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

  const validation = registerSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the information you entered.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const data = validation.data;

  if (data.confirmPassword !== undefined && data.confirmPassword !== data.password) {
    return NextResponse.json(
      {
        message: "The passwords do not match.",
        errors: { confirmPassword: ["The passwords do not match."] },
      },
      { status: 400 },
    );
  }

  const phone = normalizePhone(data.dialCode, data.phone);

  if (!phone) {
    return NextResponse.json(
      {
        message: "Enter a valid phone number for the selected country code.",
        errors: { phone: ["Enter a valid phone number."] },
      },
      { status: 400 },
    );
  }

  const invitationCode = data.invitationCode;
  const hubId = data.hubId;

  // Role always comes from the invitation record or the student default,
  // never from anything the browser posts.
  const invitation = invitationCode
    ? await prisma.registrationInvitation.findUnique({
        where: { tokenHash: hashToken(invitationCode) },
      })
    : null;

  if (invitationCode) {
    if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) {
      return NextResponse.json(
        {
          message:
            "That invitation code is not valid or has expired. Ask an administrator for a new invitation.",
          errors: { invitationCode: ["Invitation code is not valid."] },
        },
        { status: 400 },
      );
    }

    if (
      invitation.email &&
      invitation.email.trim().toLowerCase() !== data.email
    ) {
      return NextResponse.json(
        {
          message: "This invitation was issued to a different email address.",
          errors: { invitationCode: ["Invitation code is not valid."] },
        },
        { status: 400 },
      );
    }

    if (invitation.hubId !== hubId) {
      return NextResponse.json(
        {
          message: "This invitation was issued for a different hub.",
          errors: { invitationCode: ["Choose the hub named in your invitation."] },
        },
        { status: 400 },
      );
    }

    if (invitation.role === UserRole.SUPER_ADMIN) {
      return NextResponse.json(
        { message: "This invitation cannot be used." },
        { status: 400 },
      );
    }
  }

  const role = invitation ? invitation.role : UserRole.STUDENT;
  const invited = Boolean(invitation);
  const { firstName, lastName } = splitFullName(data.fullName);

  const duplicate = await prisma.user.findFirst({
    where: {
      OR: [
        { email: data.email },
        ...(data.username ? [{ username: data.username }] : []),
      ],
    },
    select: { email: true, username: true },
  });

  if (duplicate) {
    const emailTaken = duplicate.email === data.email;

    return NextResponse.json(
      {
        message: emailTaken
          ? "An account already exists for that email address. Sign in instead."
          : "That username is already taken.",
        errors: emailTaken
          ? { email: ["This email address is already registered."] }
          : { username: ["This username is already taken."] },
      },
      { status: 409 },
    );
  }

  try {
    const passwordHash = await bcrypt.hash(data.password, 12);
    const studentCode = role === UserRole.STUDENT ? await nextStudentCode() : null;
    const employeeCode =
      invitation?.employeeCode ??
      (role === UserRole.INSTRUCTOR ? await nextEmployeeCode() : null);

    const user = await prisma.$transaction(async (tx) => {
      if (invitation) {
        const claim = await tx.registrationInvitation.updateMany({
          where: {
            id: invitation.id,
            acceptedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { acceptedAt: new Date() },
        });

        if (claim.count === 0) {
          throw new InvitationUnavailable();
        }
      }

      const created = await tx.user.create({
        data: {
          hubId,
          firstName,
          lastName,
          email: data.email,
          phone: phone.e164,
          phoneCountry: phone.country,
          username: data.username ?? null,
          passwordHash,
          role,
          isActive: invited,
          emailVerifiedAt: invited ? new Date() : null,
          termsAcceptedAt: new Date(),
          registrationStatus: invited
            ? RegistrationStatus.APPROVED
            : RegistrationStatus.PENDING,
          registrationRef: invited ? null : randomBytes(16).toString("hex"),
          student:
            studentCode === null ? undefined : { create: { studentCode } },
          instructor:
            employeeCode === null ? undefined : { create: { employeeCode } },
        },
        select: {
          id: true,
          role: true,
          registrationRef: true,
          registrationStatus: true,
        },
      });

      if (invitation) {
        await tx.registrationInvitation.update({
          where: { id: invitation.id },
          data: { acceptedById: created.id },
        });
      }

      return created;
    });

    const pending = user.registrationStatus === RegistrationStatus.PENDING;

    return NextResponse.json(
      {
        message: pending
          ? "Your account has been created. An administrator must verify your identity before you can sign in."
          : "Your account is ready. You can sign in now.",
        status: user.registrationStatus,
        role: user.role,
        reference: user.registrationRef,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof InvitationUnavailable) {
      return NextResponse.json(
        {
          message:
            "That invitation has just been used. Ask an administrator for a new invitation.",
          errors: { invitationCode: ["Invitation code is not valid."] },
        },
        { status: 409 },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          message:
            "Some of these details are already registered. Check your email, username or employee number.",
        },
        { status: 409 },
      );
    }

    console.error("Registration error:", error);

    return NextResponse.json(
      { message: "Unable to create your account. Please try again." },
      { status: 500 },
    );
  }
}
