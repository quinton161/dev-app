import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { topicDependencies } from "@/src/lib/curriculum-dependencies";
import { recordAudit } from "@/src/lib/audit-log";
import { notifyCurriculumUpdated } from "@/src/lib/notifications";
import { activeHubFilter } from "@/src/lib/hub-access";

const updateSchema = z
  .object({
    number: z.number().int().min(1).max(100).optional(),
    title: z.string().trim().min(2).max(150).optional(),
    description: z
      .string()
      .trim()
      .max(2000)
      .transform((value) => value || null)
      .optional(),
    learningOutcomes: z
      .array(z.string().trim().min(1).max(500))
      .max(20)
      .optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export async function PATCH(
  request: Request,
  {
    params,
  }: {
    params: Promise<{
      curriculumId: string;
      moduleId: string;
      topicId: string;
    }>;
  },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = updateSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the topic information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { curriculumId, moduleId, topicId } = await params;
  try {
    const existing = await prisma.curriculumTopic.findFirst({
      where: {
        id: topicId,
        moduleId,
        module: {
          curriculumId,
          curriculum: await activeHubFilter(authorization.session),
        },
      },
      select: {
        id: true,
        number: true,
        module: { select: { curriculum: { select: { name: true } } } },
      },
    });
    if (!existing) {
      return NextResponse.json({ message: "Topic not found." }, { status: 404 });
    }

    const { archived, ...rest } = validation.data;
    const topic = await prisma.curriculumTopic.update({
      where: { id: topicId },
      data: {
        ...rest,
        ...(archived !== undefined
          ? { archivedAt: archived ? new Date() : null }
          : {}),
      },
      select: { id: true, number: true, title: true, archivedAt: true },
    });

    await recordAudit(authorization.session.user, {
      action:
        archived === true
          ? "TOPIC_ARCHIVED"
          : archived === false
            ? "TOPIC_RESTORED"
            : "TOPIC_UPDATED",
      entityType: "CurriculumTopic",
      entityId: topic.id,
      summary:
        archived === true
          ? `Archived topic ${topic.number}: ${topic.title}.`
          : archived === false
            ? `Restored topic ${topic.number}: ${topic.title}.`
            : `Edited topic ${topic.number}: ${topic.title}.`,
    });

    if (archived === undefined) {
      await notifyCurriculumUpdated(
        curriculumId,
        `Topic ${topic.number} (${topic.title}) was edited in ${existing.module.curriculum.name}.`,
      );
    }

    return NextResponse.json({
      message:
        archived === true
          ? "Topic archived."
          : archived === false
            ? "Topic restored."
            : "Topic updated successfully.",
      topic,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That topic number is already used in this module." },
        { status: 409 },
      );
    }
    console.error("Curriculum topic update error:", error);
    return NextResponse.json(
      { message: "Unable to update the topic." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{
      curriculumId: string;
      moduleId: string;
      topicId: string;
    }>;
  },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { curriculumId, moduleId, topicId } = await params;
  try {
    const existing = await prisma.curriculumTopic.findFirst({
      where: {
        id: topicId,
        moduleId,
        module: {
          curriculumId,
          curriculum: await activeHubFilter(authorization.session),
        },
      },
      select: { id: true, number: true, title: true },
    });
    if (!existing) {
      return NextResponse.json(
        { message: "Topic not found." },
        { status: 404 },
      );
    }

    const dependencies = await topicDependencies(topicId);
    if (dependencies.hasDependencies) {
      return NextResponse.json(
        {
          message: `This topic is still referenced by ${dependencies.blockers.join(", ")}. Archive it instead of deleting it so the teaching record stays intact.`,
          blockers: dependencies.blockers,
          counts: dependencies.counts,
        },
        { status: 409 },
      );
    }

    await prisma.curriculumTopic.delete({ where: { id: topicId } });

    await recordAudit(authorization.session.user, {
      action: "TOPIC_DELETED",
      entityType: "CurriculumTopic",
      entityId: existing.id,
      summary: `Deleted unused topic ${existing.number}: ${existing.title}.`,
    });

    await notifyCurriculumUpdated(
      curriculumId,
      `Topic ${existing.number} (${existing.title}) was removed.`,
    );

    return NextResponse.json({ message: "Topic deleted successfully." });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Topic not found." },
        { status: 404 },
      );
    }
    console.error("Curriculum topic deletion error:", error);
    return NextResponse.json(
      { message: "Unable to delete the topic." },
      { status: 500 },
    );
  }
}
