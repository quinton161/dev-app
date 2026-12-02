import { NextResponse } from "next/server";
import { auth } from "../../../../auth";
import { UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

export const registrationReviewRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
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

  if (!registrationReviewRoles.includes(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to review registrations." },
      { status: 403 },
    );
  }

  try {
    const registrations = await prisma.user.findMany({
      where: {
        registrationStatus: "PENDING",
        ...(await activeHubFilter(session)),
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        username: true,
        createdAt: true,
        student: { select: { studentCode: true } },
      },
    });

    return NextResponse.json({
      registrations: registrations.map((registration) => ({
        id: registration.id,
        name: `${registration.firstName} ${registration.lastName}`.trim(),
        email: registration.email,
        phone: registration.phone,
        username: registration.username,
        studentCode: registration.student?.studentCode ?? null,
        submittedAt: registration.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("Registration list error:", error);
    return NextResponse.json(
      { message: "Unable to load registration requests." },
      { status: 500 },
    );
  }
}
