import { NextResponse } from "next/server";
import { auth } from "../../../../auth";
import { PasswordResetStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

const resetRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

export async function GET() {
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
      { message: "You are not allowed to view reset requests." },
      { status: 403 },
    );
  }

  try {
    const requests = await prisma.passwordReset.findMany({
      where: {
        user: await activeHubFilter(session),
        status: {
          in: [PasswordResetStatus.REQUESTED, PasswordResetStatus.ISSUED],
        },
      },
      orderBy: { requestedAt: "desc" },
      take: 30,
      select: {
        id: true,
        status: true,
        requestedAt: true,
        issuedAt: true,
        expiresAt: true,
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return NextResponse.json({
      requests: requests.map((request) => ({
        id: request.id,
        status:
          request.status === PasswordResetStatus.ISSUED &&
          request.expiresAt &&
          request.expiresAt <= new Date()
            ? "EXPIRED"
            : request.status,
        requestedAt: request.requestedAt.toISOString(),
        issuedAt: request.issuedAt?.toISOString() ?? null,
        expiresAt: request.expiresAt?.toISOString() ?? null,
        name: `${request.user.firstName} ${request.user.lastName}`.trim(),
        email: request.user.email,
        role: request.user.role,
      })),
    });
  } catch (error) {
    console.error("Reset request list error:", error);
    return NextResponse.json(
      { message: "Unable to load reset requests." },
      { status: 500 },
    );
  }
}
