import { and, type Condition } from "@prisma/orm-postgres/orm-client";
import type { Contract } from "@/src/prisma/contract";
import type { ModelAccessor } from "@prisma/orm-postgres/orm-client";
import { db } from "./prisma";
import type { ExistingScheduledItem } from "./lesson-plan-draft";

type PlanAccessor = ModelAccessor<Contract, "TeachingPlan", "public">;

function planFilter(
  plan: PlanAccessor,
  options: {
    cohortId?: string | null;
    instructorId?: string | null;
    excludePlanId?: string | null;
  },
): Condition {
  const conditions: Condition[] = [plan.status.in(["DRAFT", "APPROVED"])];
  if (options.cohortId) {
    conditions.push(plan.cohortId.eq(options.cohortId));
  }
  if (options.instructorId) {
    conditions.push(plan.instructorId.eq(options.instructorId));
  }
  if (options.excludePlanId) {
    conditions.push(plan.id.neq(options.excludePlanId));
  }
  return conditions.length === 1 ? conditions[0]! : and(...conditions);
}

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

  const items = await db.orm.public.TeachingPlanItem
    .select("id", "title", "date", "startMinutes", "endMinutes")
    .include("plan", (plan) =>
      plan.select("id", "status", "cohortId", "instructorId"),
    )
    .include("record", (record) => record.select("id"))
    .where((item) =>
      and(
        item.date.gte(new Date(`${from}T00:00:00.000Z`)),
        item.date.lte(new Date(`${to}T00:00:00.000Z`)),
        item.plan!.some((plan) =>
          planFilter(plan, { cohortId, instructorId, excludePlanId }),
        ),
      ),
    )
    .all();

  return items.map((item) => ({
    id: item.id,
    planId: item.plan!.id,
    planStatus: item.plan!.status,
    cohortId: item.plan!.cohortId,
    instructorId: item.plan!.instructorId,
    date: item.date.toISOString().slice(0, 10),
    title: item.title,
    startMinutes: item.startMinutes,
    endMinutes: item.endMinutes,
    hasRecord: Boolean(item.record),
  }));
}
