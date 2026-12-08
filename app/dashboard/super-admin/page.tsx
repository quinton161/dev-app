import { UserRole } from "@/src/generated/prisma/enums";
import { requireRole } from "@/src/lib/authorization";
import { activeHubId } from "@/src/lib/hub-access";
import { LeadershipOverview } from "../leadership-overview";

export default async function SuperAdminDashboardPage() {
  const session = await requireRole([UserRole.SUPER_ADMIN]);
  return <LeadershipOverview name={session.user.name} hubId={await activeHubId(session)} />;
}
