import { UserRole } from "@/src/generated/prisma/enums";

export const studentManagementRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
  UserRole.ACADEMIC_COORDINATOR,
  UserRole.INSTRUCTOR,
];

export const studentRegistrationRoles: UserRole[] = [
  UserRole.SUPER_ADMIN,
  UserRole.ADMIN,
];

export function canManageStudentAccounts(role: UserRole) {
  return studentManagementRoles.includes(role);
}
