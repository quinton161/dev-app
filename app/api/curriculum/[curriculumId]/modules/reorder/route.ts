import { NextResponse } from "next/server";
import { CurriculumType } from "@/src/generated/prisma/enums";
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
  { params }: { params: Promise<{ curriculumId: string }> },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { curriculumId } = await params;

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
      { message: "Send the module ids in their new order." },
      { status: 400 },
    );
  }

  try {
    const curriculum = await prisma.curriculum.findFirst({
      where: { id: curriculumId, ...(await activeHubFilter(authorization.session)) },
      select: {
        id: true,
        name: true,
        type: true,
        modules: { select: { id: true } },
      },
    });

    if (!curriculum) {
      return NextResponse.json(
        { message: "Curriculum not found." },
        { status: 404 },
      );
    }

    const known = new Set(curriculum.modules.map((module) => module.id));
    const order = validation.data.order;

    if (
      order.length !== known.size ||
      new Set(order).size !== order.length ||
      order.some((id) => !known.has(id))
    ) {
      return NextResponse.json(
        { message: "The new order must include every module exactly once." },
        { status: 400 },
      );
    }

    const firstNumber =
      curriculum.type === CurriculumType.CRASH_COURSE ? 1 : 4;

    // Module numbers are unique per curriculum, so shift everything to a
    // temporary negative range before writing the final sequence.
    await prisma.$transaction(async (tx) => {
      for (const [index, moduleId] of order.entries()) {
        await tx.curriculumModule.update({
          where: { id: moduleId },
          data: { number: -(index + 1) },
        });
      }

      for (const [index, moduleId] of order.entries()) {
        await tx.curriculumModule.update({
          where: { id: moduleId },
          data: { number: firstNumber + index },
        });
      }
    });

    await recordAudit(authorization.session.user, {
      action: "MODULES_REORDERED",
      entityType: "Curriculum",
      entityId: curriculum.id,
      summary: `Reordered the modules of ${curriculum.name}.`,
      metadata: { order },
    });

    return NextResponse.json({
      message: "Module order saved.",
      order,
    });
  } catch (error) {
    console.error("Module reorder error:", error);
    return NextResponse.json(
      { message: "Unable to save the new module order." },
      { status: 500 },
    );
  }
}
