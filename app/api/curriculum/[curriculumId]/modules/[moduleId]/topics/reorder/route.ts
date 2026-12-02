import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { recordAudit } from "@/src/lib/audit-log";
import { activeHubFilter } from "@/src/lib/hub-access";

const schema = z.object({
  order: z.array(z.string().trim().min(1)).min(1).max(200),
});

export async function POST(
  request: Request,
  {
    params,
  }: { params: Promise<{ curriculumId: string; moduleId: string }> },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { curriculumId, moduleId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = schema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Send the topic ids in their new order." },
      { status: 400 },
    );
  }

  try {
    const parentModule = await prisma.curriculumModule.findFirst({
      where: {
        id: moduleId,
        curriculumId,
        curriculum: await activeHubFilter(authorization.session),
      },
      select: {
        id: true,
        title: true,
        topics: { select: { id: true } },
      },
    });

    if (!parentModule) {
      return NextResponse.json(
        { message: "Module not found." },
        { status: 404 },
      );
    }

    const known = new Set(parentModule.topics.map((topic) => topic.id));
    const order = validation.data.order;

    if (
      order.length !== known.size ||
      new Set(order).size !== order.length ||
      order.some((id) => !known.has(id))
    ) {
      return NextResponse.json(
        { message: "The new order must include every topic exactly once." },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (tx) => {
      for (const [index, topicId] of order.entries()) {
        await tx.curriculumTopic.update({
          where: { id: topicId },
          data: { number: -(index + 1) },
        });
      }

      for (const [index, topicId] of order.entries()) {
        await tx.curriculumTopic.update({
          where: { id: topicId },
          data: { number: index + 1 },
        });
      }
    });

    await recordAudit(authorization.session.user, {
      action: "TOPICS_REORDERED",
      entityType: "CurriculumModule",
      entityId: moduleId,
      summary: `Reordered the topics of ${parentModule.title}.`,
      metadata: { order },
    });

    return NextResponse.json({ message: "Topic order saved.", order });
  } catch (error) {
    console.error("Topic reorder error:", error);
    return NextResponse.json(
      { message: "Unable to save the new topic order." },
      { status: 500 },
    );
  }
}
