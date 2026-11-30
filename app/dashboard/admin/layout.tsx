import type { ReactNode } from "react";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole([
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.ACADEMIC_COORDINATOR,
  ]);
  return children;
}