import { UserRole } from "@/src/generated/prisma/enums";
import type { Prisma } from "@/src/generated/prisma/client";
import type { Session } from "next-auth";

export const cohortManagerRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
];

export function canManageCohorts(role: UserRole) {
  return cohortManagerRoles.includes(role);
}

export function visibleCohortWhere(
  session: Session,
): Prisma.CohortWhereInput {
  if (
    session.user.role === UserRole.INSTRUCTOR &&
    session.user.id
  ) {
    return { instructor: { userId: session.user.id } };
  }

  if (session.user.role === UserRole.STUDENT && session.user.id) {
    return {
      enrollments: {
        some: { student: { userId: session.user.id } },
      },
    };
  }

  return {};
}
