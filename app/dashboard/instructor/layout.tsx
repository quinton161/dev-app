import type { ReactNode } from "react";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";

export default async function InstructorLayout({ children }: { children: ReactNode }) {
  await requireRole([UserRole.INSTRUCTOR]);
  return children;
}