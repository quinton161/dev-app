import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PasswordResetStatus } from "@/src/generated/prisma/enums";
import { passwordSchema } from "@/src/lib/password-policy";
import { prisma } from "@/src/lib/prisma";
import { clientIdentifier, consumeRateLimit } from "@/src/lib/rate-limit";
import { hashToken } from "@/src/lib/registration";

const resetSchema = z
  .object({
    token: z.string().trim().min(20).max(200),
    password: passwordSchema,
  })
  .strict();

export async function POST(request: Request) {
  const allowed = await consumeRateLimit({
    scope: "reset-password",
    identifier: clientIdentifier(request),
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });

  if (!allowed) {
    return NextResponse.json(
      { message: "Too many attempts. Please try again later." },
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

  const validation = resetSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check your new password.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { token, password } = validation.data;

  try {
    const reset = await prisma.passwordReset.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        usedAt: true,
        user: { select: { id: true, passwordHash: true, isActive: true } },
      },
    });

    if (
      !reset ||
      reset.status !== PasswordResetStatus.ISSUED ||
      reset.usedAt ||
      !reset.expiresAt ||
      reset.expiresAt <= new Date() ||
      !reset.user.isActive
    ) {
      return NextResponse.json(
        {
          message:
            "That reset link is no longer valid. Ask an administrator for a new one.",
        },
        { status: 400 },
      );
    }

    const reusesCurrentPassword = await bcrypt.compare(
      password,
      reset.user.passwordHash,
    );

    if (reusesCurrentPassword) {
      return NextResponse.json(
        {
          message: "Choose a password you have not used before.",
          errors: { password: ["Choose a different password."] },
        },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: reset.user.id },
        data: { passwordHash, mustChangePassword: false },
      }),
      prisma.passwordReset.update({
        where: { id: reset.id },
        data: {
          status: PasswordResetStatus.USED,
          usedAt: new Date(),
        },
      }),
    ]);

    return NextResponse.json({
      message: "Your password has been changed. You can sign in now.",
    });
  } catch (error) {
    console.error("Password reset error:", error);

    return NextResponse.json(
      { message: "Unable to reset your password. Please try again." },
      { status: 500 },
    );
  }
}
