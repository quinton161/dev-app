import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { UserRole } from "@/src/generated/prisma/enums";
import { auth } from "../../auth";
import { rejectPendingPasswordChange } from "./password-policy";

export const curriculumManagerRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
];

export function canManageCurriculum(role: UserRole) {
  return curriculumManagerRoles.includes(role);
}

export type CurriculumManagerResult =
  | { authorized: true; session: Session }
  | { authorized: false; response: NextResponse };

export async function requireCurriculumManager(): Promise<CurriculumManagerResult> {
  const session = await auth();

  if (!session?.user) {
    return {
      authorized: false,
      response: NextResponse.json(
        { message: "Please sign in." },
        { status: 401 },
      ),
    };
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return { authorized: false, response: passwordChangeResponse };
  }

  if (!canManageCurriculum(session.user.role)) {
    return {
      authorized: false,
      response: NextResponse.json(
        { message: "You are not allowed to manage curriculum." },
        { status: 403 },
      ),
    };
  }

  return { authorized: true, session };
}
