import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { academicApproverRoles } from "@/src/lib/assignment-access";
import { notifyPlanPublished } from "@/src/lib/notifications";
import { defaultLessonTimestamps } from "@/src/lib/lesson-schedule";
import { activeHubFilter } from "@/src/lib/hub-access";

const approvalSchema = z.object({
  status: z.enum(["APPROVED", "DRAFT"]),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ planId: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!academicApproverRoles.includes(session.user.role)) {
    return NextResponse.json(
      { message: "Only administrators can approve teaching plans." },
      { status: 403 },
    );
  }

  const { planId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = approvalSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Unknown plan status." },
      { status: 400 },
    );
  }

  try {
    const plan = await prisma.teachingPlan.findFirst({
      where: {
        id: planId,
        cohort: await activeHubFilter(session),
      },
      select: {
        id: true,
        status: true,
        _count: { select: { items: true } },
        cohort: { select: { timeZone: true } },
        items: {
          select: {
            id: true,
            date: true,
            isAssessment: true,
            startMinutes: true,
            endMinutes: true,
            timeZone: true,
          },
        },
      },
    });

    if (!plan) {
      return NextResponse.json(
        { message: "Teaching plan not found." },
        { status: 404 },
      );
    }

    if (validation.data.status === "APPROVED" && plan._count.items === 0) {
      return NextResponse.json(
        { message: "A plan needs lessons before it can be approved." },
        { status: 400 },
      );
    }

    // Approving a plan makes it visible on student calendars, so every lesson
    // must carry a time. Planned lessons without one receive the standard
    // teaching block instead of showing an empty slot.
    const updated = await prisma.$transaction(async (tx) => {
      if (validation.data.status === "APPROVED") {
        for (const item of plan.items) {
          const timeZone = item.timeZone ?? plan.cohort.timeZone;
          const times = defaultLessonTimestamps(
            item.date.toISOString().slice(0, 10),
            item.isAssessment,
            timeZone,
          );

          if (item.startMinutes !== null && item.endMinutes !== null) {
            continue;
          }

          await tx.teachingPlanItem.update({
            where: { id: item.id },
            data: {
              startMinutes: item.startMinutes ?? times.startMinutes,
              endMinutes: item.endMinutes ?? times.endMinutes,
              timeZone,
              startsAtUtc: times.startsAtUtc,
              endsAtUtc: times.endsAtUtc,
            },
          });
        }
      }

      return tx.teachingPlan.update({
        where: { id: planId },
        data: { status: validation.data.status },
        select: { id: true, status: true },
      });
    });

    if (validation.data.status === "APPROVED") {
      await notifyPlanPublished(planId);
    }

    return NextResponse.json({
      message:
        validation.data.status === "APPROVED"
          ? "Teaching plan approved."
          : "Approval withdrawn; the plan is a draft again.",
      plan: updated,
    });
  } catch (error) {
    console.error("Teaching plan approval error:", error);
    return NextResponse.json(
      { message: "Unable to update the teaching plan." },
      { status: 500 },
    );
  }
}
