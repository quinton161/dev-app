import { prisma } from "./prisma";
import type { ExistingScheduledItem } from "./lesson-plan-draft";

/**
 * Lessons already on the shared calendar for a cohort or instructor. Drafts are
 * included so an instructor is warned before publishing a clashing lesson.
 */
export async function scheduledItemsForPlanning({
  cohortId,
  instructorId,
  excludePlanId,
  from,
  to,
}: {
  cohortId?: string | null;
  instructorId?: string | null;
  excludePlanId?: string | null;
  from: string;
  to: string;
}): Promise<ExistingScheduledItem[]> {
  if (!cohortId && !instructorId) {
    return [];
  }

  const items = await prisma.teachingPlanItem.findMany({
    where: {
      date: {
        gte: new Date(`${from}T00:00:00.000Z`),
        lte: new Date(`${to}T00:00:00.000Z`),
      },
      plan: {
        ...(cohortId ? { cohortId } : {}),
        ...(instructorId ? { instructorId } : {}),
        ...(excludePlanId ? { id: { not: excludePlanId } } : {}),
        status: { in: ["DRAFT", "APPROVED"] },
      },
    },
    select: {
      id: true,
      title: true,
      date: true,
      startMinutes: true,
      endMinutes: true,
      plan: {
        select: {
          id: true,
          status: true,
          cohortId: true,
          instructorId: true,
        },
      },
      record: { select: { id: true } },
    },
  });

  return items.map((item) => ({
    id: item.id,
    planId: item.plan.id,
    planStatus: item.plan.status,
    cohortId: item.plan.cohortId,
    instructorId: item.plan.instructorId,
    date: item.date.toISOString().slice(0, 10),
    title: item.title,
    startMinutes: item.startMinutes,
    endMinutes: item.endMinutes,
    hasRecord: Boolean(item.record),
  }));
}
