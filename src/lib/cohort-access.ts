import { UserRole } from "@/src/generated/prisma/enums";
import type { Prisma } from "@/src/generated/prisma/client";
import type { Session } from "next-auth";
import { activeHubFilter } from "@/src/lib/hub-access";

export const cohortManagerRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
];

export function canManageCohorts(role: UserRole) {
  return cohortManagerRoles.includes(role);
}

export async function visibleCohortWhere(
  session: Session,
): Promise<Prisma.CohortWhereInput> {
  const hubFilter = await activeHubFilter(session);
  if (
    session.user.role === UserRole.INSTRUCTOR &&
    session.user.id
  ) {
    return { ...hubFilter, instructor: { userId: session.user.id } };
  }

  if (session.user.role === UserRole.STUDENT && session.user.id) {
    return {
      ...hubFilter,
      enrollments: {
        some: { student: { userId: session.user.id } },
      },
    };
  }

  return hubFilter;
}
