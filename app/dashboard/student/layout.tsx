import type { ReactNode } from "react";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";

export default async function StudentLayout({ children }: { children: ReactNode }) {
  await requireRole([UserRole.STUDENT]);
  return children;
}