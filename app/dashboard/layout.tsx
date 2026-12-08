import type { ReactNode } from "react";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import { activeHubId } from "@/src/lib/hub-access";
import { findHub } from "@/src/lib/hubs";
import DashboardShell from "./dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole(Object.values(UserRole));
  const role = session.user.role;
  const userName = session.user.name ?? session.user.email ?? "User";
  const selectedHubId = await activeHubId(session);
  const hub = findHub(selectedHubId ?? session.user.hubId);

  return (
    <DashboardShell
      role={role}
      userId={session.user.id}
      userName={userName}
      userEmail={session.user.email ?? ""}
      hub={hub}
      selectedHubId={
        role === UserRole.SUPER_ADMIN ? selectedHubId : undefined
      }
    >
      {children}
    </DashboardShell>
  );
}
