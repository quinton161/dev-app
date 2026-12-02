import { cookies } from "next/headers";
import type { Session } from "next-auth";
import { UserRole } from "@/src/generated/prisma/enums";
import {
  ALL_HUBS_FILTER,
  HUB_COOKIE,
  isHubId,
} from "@/src/lib/hubs";

export async function activeHubId(session: Session): Promise<string | null> {
  if (session.user.role !== UserRole.SUPER_ADMIN) {
    return session.user.hubId;
  }

  const selected = (await cookies()).get(HUB_COOKIE)?.value;
  if (selected === ALL_HUBS_FILTER) {
    return null;
  }

  return selected && isHubId(selected) ? selected : session.user.hubId;
}

export async function activeHubFilter(
  session: Session,
): Promise<{ hubId?: string }> {
  const hubId = await activeHubId(session);
  return hubId ? { hubId } : {};
}
