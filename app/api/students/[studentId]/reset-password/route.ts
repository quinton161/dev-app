import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "../../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { canManageStudentAccounts } from "@/src/lib/student-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { activeHubFilter } from "@/src/lib/hub-access";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ studentId: string }> },
) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!canManageStudentAccounts(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to reset student passwords." },
      { status: 403 },
    );
  }

  const { studentId } = await params;

  try {
    const student = await prisma.student.findFirst({
      where: {
        id: studentId,
        user: { isActive: true, ...(await activeHubFilter(session)) },
      },
      select: { userId: true },
    });

    if (!student) {
      return NextResponse.json(
        { message: "Active student account not found." },
        { status: 404 },
      );
    }

    const temporaryPassword = randomBytes(24).toString("base64url");
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);

    await prisma.user.update({
      where: { id: student.userId },
      data: { passwordHash, mustChangePassword: true },
    });

    return NextResponse.json({
      message:
        "Temporary password created. Copy it now; it will not be shown again.",
      temporaryPassword,
    }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Student password reset error:", error);
    return NextResponse.json(
      { message: "Unable to reset the student password." },
      { status: 500 },
    );
  }
}
