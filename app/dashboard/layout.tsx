import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import { HUB_COOKIE, findHub } from "@/src/lib/hubs";
import DashboardShell from "./dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireRole(Object.values(UserRole));
  const role = session.user.role;
  const userName = session.user.name ?? session.user.email ?? "User";
  const cookieStore = await cookies();
  const hub = findHub(cookieStore.get(HUB_COOKIE)?.value);

  return (
    <DashboardShell
      role={role}
      userName={userName}
      userEmail={session.user.email ?? ""}
      hub={hub}
    >
      {children}
    </DashboardShell>
  );
}
