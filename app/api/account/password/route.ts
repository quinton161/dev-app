import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(12, "New password must be at least 12 characters.")
      .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 72,
        "New password must not exceed 72 UTF-8 bytes.",
      ),
  })
  .strict();

export async function PATCH(request: Request) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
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

  const validation = passwordSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the password requirements.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { passwordHash: true, isActive: true },
    });

    if (!user?.isActive) {
      return NextResponse.json(
        { message: "Your account is unavailable. Please contact an administrator." },
        { status: 403 },
      );
    }

    if (!(await bcrypt.compare(validation.data.currentPassword, user.passwordHash))) {
      return NextResponse.json(
        { message: "Current password is incorrect." },
        { status: 400 },
      );
    }

    if (
      await bcrypt.compare(validation.data.newPassword, user.passwordHash)
    ) {
      return NextResponse.json(
        { message: "Choose a new password different from your current one." },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(validation.data.newPassword, 12);

    await prisma.user.update({
      where: { id: session.user.id },
      data: { passwordHash, mustChangePassword: false },
    });

    return NextResponse.json({ message: "Password changed successfully." });
  } catch (error) {
    console.error("Password change error:", error);
    return NextResponse.json(
      { message: "Unable to change your password." },
      { status: 500 },
    );
  }
}
