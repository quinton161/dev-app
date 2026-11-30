import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 12;

/** One password rule for registration, reset and account changes. */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .refine(
    (value) => Buffer.byteLength(value, "utf8") <= 72,
    "Password must not exceed 72 UTF-8 bytes.",
  );

export function rejectPendingPasswordChange(session: Session) {
  if (!session.user.mustChangePassword) {
    return null;
  }

  return NextResponse.json(
    { message: "Change your temporary password before continuing." },
    { status: 403, headers: { "X-Password-Change-Required": "true" } },
  );
}
