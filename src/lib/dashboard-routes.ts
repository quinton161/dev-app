import { UserRole, type UserRole as UserRoleType } from "@/src/generated/prisma/enums";

export const DASHBOARD_ROUTE_BY_ROLE: Record<UserRoleType, string> = {
  [UserRole.SUPER_ADMIN]: "/dashboard/super-admin",
  [UserRole.ADMIN]: "/dashboard/admin",
  [UserRole.INSTRUCTOR]: "/dashboard/instructor",
  [UserRole.STUDENT]: "/dashboard/student",
  [UserRole.ACADEMIC_COORDINATOR]: "/dashboard/coordinator",
};

export function dashboardRouteForRole(role: UserRoleType): string {
  return DASHBOARD_ROUTE_BY_ROLE[role];
}
