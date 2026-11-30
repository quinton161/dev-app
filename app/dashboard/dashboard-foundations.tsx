import type { ReactNode } from "react";
import { Suspense } from "react";
import type { UserRole as UserRoleType } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import {
  EmptyState,
  LoadingState,
  MetricCard,
  PageHeader,
  Panel,
} from "@/src/components/uhms/primitives";

export const DashboardPageHeader = PageHeader;
export const DashboardMetricCard = MetricCard;
export const DashboardPanel = Panel;
export const DashboardEmptyState = EmptyState;
export const DashboardLoadingState = LoadingState;

export function GuardedRoleDashboardLayout({
  role,
  roleName,
  children,
}: {
  role: UserRoleType;
  roleName: string;
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={<LoadingState label={`Checking ${roleName} access...`} />}
    >
      <RoleAccessGate role={role}>{children}</RoleAccessGate>
    </Suspense>
  );
}

async function RoleAccessGate({
  role,
  children,
}: {
  role: UserRoleType;
  children: ReactNode;
}) {
  await requireRole([role]);
  return children;
}
