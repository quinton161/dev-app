import { redirect } from "next/navigation";
import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import { dashboardRouteForRole } from "@/src/lib/dashboard-routes";

export default async function DashboardPage() {
  const session = await requireRole(Object.values(UserRole));
  redirect(dashboardRouteForRole(session.user.role));
}
