import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../../../auth";
import { EnrollmentStatus } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import { canManageCohorts } from "@/src/lib/cohort-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

const statusSchema = z.object({
  status: z.enum([EnrollmentStatus.COMPLETED, EnrollmentStatus.WITHDRAWN]),
});

export async function PATCH(
  request: Request,
  {
    params,
  }: { params: Promise<{ cohortId: string; studentId: string }> },
) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!canManageCohorts(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to manage cohort enrollments." },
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

  const validation = statusSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose a valid enrollment status." },
      { status: 400 },
    );
  }

  const { cohortId, studentId } = await params;

  try {
    const result = await prisma.enrollment.updateMany({
      where: {
        cohortId,
        studentId,
        status: "ACTIVE",
        cohort: await activeHubFilter(session),
        student: { user: await activeHubFilter(session) },
      },
      data: { status: validation.data.status },
    });

    if (result.count === 0) {
      return NextResponse.json(
        { message: "Active enrollment not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      message:
        validation.data.status === EnrollmentStatus.COMPLETED
          ? "Enrollment marked as completed."
          : "Student withdrawn from the cohort.",
    });
  } catch (error) {
    console.error("Cohort enrollment update error:", error);
    return NextResponse.json(
      { message: "Unable to update the enrollment." },
      { status: 500 },
    );
  }
}
