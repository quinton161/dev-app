import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../../auth";
import { Prisma } from "@/src/generated/prisma/client";
import { RegistrationStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

const reviewRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

const decisionSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
  })
  .strict();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!reviewRoles.includes(session.user.role)) {
    return NextResponse.json(
      { message: "Only administrators can review registrations." },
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

  const validation = decisionSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose whether to approve or decline this registration." },
      { status: 400 },
    );
  }

  const { userId } = await params;

  try {
    const registration = await prisma.user.findFirst({
      where: {
        id: userId,
        role: UserRole.STUDENT,
        registrationStatus: RegistrationStatus.PENDING,
        ...(await activeHubFilter(session)),
      },
      select: { id: true },
    });

    if (!registration) {
      return NextResponse.json(
        { message: "That registration is no longer awaiting review." },
        { status: 404 },
      );
    }

    const approved = validation.data.decision === "APPROVE";

    const updated = await prisma.user.update({
      where: { id: registration.id },
      data: {
        isActive: approved,
        registrationStatus: approved
          ? RegistrationStatus.APPROVED
          : RegistrationStatus.REJECTED,
        emailVerifiedAt: approved ? new Date() : null,
        reviewedAt: new Date(),
      },
      select: {
        firstName: true,
        lastName: true,
        email: true,
        registrationStatus: true,
      },
    });

    return NextResponse.json({
      message: approved
        ? `${updated.firstName} ${updated.lastName} can now sign in.`
        : `The registration for ${updated.firstName} ${updated.lastName} was declined.`,
      registration: updated,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "That registration no longer exists." },
        { status: 404 },
      );
    }

    console.error("Registration review error:", error);
    return NextResponse.json(
      { message: "Unable to update this registration." },
      { status: 500 },
    );
  }
}
