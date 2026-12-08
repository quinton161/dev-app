import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import { LeadershipOverview } from "../leadership-overview";

export default async function CoordinatorDashboardPage() {
  const session = await requireRole([UserRole.ACADEMIC_COORDINATOR]);
  return <LeadershipOverview academic name={session.user.name} />;
}
