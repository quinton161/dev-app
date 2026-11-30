import type { ReactNode } from "react";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import DashboardShell from "./dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole(Object.values(UserRole));
  const role = session.user.role;
  const userName = session.user.name ?? session.user.email ?? "User";

  return (
    <DashboardShell
      role={role}
      userName={userName}
      userEmail={session.user.email ?? ""}
    >
      {children}
    </DashboardShell>
  );
}