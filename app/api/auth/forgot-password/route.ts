import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { clientIdentifier, consumeRateLimit } from "@/src/lib/rate-limit";
import { PasswordResetStatus } from "@/src/generated/prisma/enums";

const requestSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254)
      .email()
      .transform((value) => value.toLowerCase()),
  })
  .strict();

/**
 * Creates a password reset request for the academic office. This deployment has
 * no mail transport, so an administrator issues the one-time reset link from the
 * staff console instead of the member receiving an email.
 */
export async function POST(request: Request) {
  const allowed = await consumeRateLimit({
    scope: "forgot-password",
    identifier: clientIdentifier(request),
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });

  if (!allowed) {
    return NextResponse.json(
      { message: "Too many reset requests. Please try again later." },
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

  const validation = requestSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Enter the email address on your UHMS account.",
        errors: { email: ["Enter a valid email address."] },
      },
      { status: 400 },
    );
  }

  const { email } = validation.data;

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });

    if (user?.isActive) {
      await prisma.$transaction([
        prisma.passwordReset.updateMany({
          where: { userId: user.id, status: PasswordResetStatus.REQUESTED },
          data: { status: PasswordResetStatus.CANCELLED },
        }),
        prisma.passwordReset.create({
          data: { userId: user.id, status: PasswordResetStatus.REQUESTED },
        }),
      ]);
    }

    // The response is identical whether or not the address exists.
    return NextResponse.json({
      message:
        "Your request has been sent to the academic office. An administrator will issue a one-time reset link for your account.",
    });
  } catch (error) {
    console.error("Password reset request error:", error);

    return NextResponse.json(
      { message: "Unable to send your request. Please try again." },
      { status: 500 },
    );
  }
}
