import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { PasswordResetStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  PASSWORD_RESET_TTL_MS,
  generateToken,
  hashToken,
} from "@/src/lib/registration";
import { activeHubFilter } from "@/src/lib/hub-access";

const resetRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ resetId: string }> },
) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!resetRoles.includes(session.user.role)) {
    return NextResponse.json(
      { message: "Only administrators can issue reset links." },
      { status: 403 },
    );
  }

  const { resetId } = await params;

  try {
    // A link that was never used or has expired can be reissued safely; the
    // transaction below cancels every earlier unused link for the account.
    const reset = await prisma.passwordReset.findFirst({
      where: {
        id: resetId,
        user: await activeHubFilter(session),
        status: {
          in: [PasswordResetStatus.REQUESTED, PasswordResetStatus.ISSUED],
        },
      },
      select: {
        id: true,
        userId: true,
        user: { select: { firstName: true, email: true, isActive: true } },
      },
    });

    if (!reset || !reset.user.isActive) {
      return NextResponse.json(
        { message: "That request is no longer awaiting a reset link." },
        { status: 404 },
      );
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await prisma.$transaction([
      prisma.passwordReset.updateMany({
        where: {
          userId: reset.userId,
          status: PasswordResetStatus.ISSUED,
        },
        data: { status: PasswordResetStatus.CANCELLED },
      }),
      prisma.passwordReset.update({
        where: { id: reset.id },
        data: {
          status: PasswordResetStatus.ISSUED,
          tokenHash: hashToken(token),
          expiresAt,
          issuedAt: new Date(),
          issuedById: session.user.id,
        },
      }),
    ]);

    return NextResponse.json({
      message: `A one-time reset link for ${reset.user.firstName} is ready. Share it privately; it expires in one hour.`,
      resetUrl: `/reset-password?token=${token}`,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("Reset link issue error:", error);
    return NextResponse.json(
      { message: "Unable to issue a reset link." },
      { status: 500 },
    );
  }
}
