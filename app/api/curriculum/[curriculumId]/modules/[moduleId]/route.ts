import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { CurriculumType } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { moduleDependencies } from "@/src/lib/curriculum-dependencies";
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
  }: { params: Promise<{ curriculumId: string; moduleId: string }> },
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
        message: "Please check the module information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { curriculumId, moduleId } = await params;
  try {
    const existing = await prisma.curriculumModule.findFirst({
      where: {
        id: moduleId,
        curriculumId,
        curriculum: await activeHubFilter(authorization.session),
      },
      select: { curriculum: { select: { type: true, name: true } } },
    });
    if (!existing) {
      return NextResponse.json({ message: "Module not found." }, { status: 404 });
    }

    const number = validation.data.number;
    if (number !== undefined) {
      const minimumNumber =
        existing.curriculum.type === CurriculumType.CRASH_COURSE ? 1 : 4;
      const maximumNumber =
        existing.curriculum.type === CurriculumType.CRASH_COURSE ? 3 : 100;
      if (number < minimumNumber || number > maximumNumber) {
        return NextResponse.json(
          {
            message:
              existing.curriculum.type === CurriculumType.CRASH_COURSE
                ? "Crash Course modules must be numbered 1 to 3."
                : "Specialisation modules must be numbered 4 or higher.",
          },
          { status: 400 },
        );
      }
    }

    const { archived, ...rest } = validation.data;
    const curriculumModule = await prisma.curriculumModule.update({
      where: { id: moduleId },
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
          ? "MODULE_ARCHIVED"
          : archived === false
            ? "MODULE_RESTORED"
            : "MODULE_UPDATED",
      entityType: "CurriculumModule",
      entityId: curriculumModule.id,
      summary:
        archived === true
          ? `Archived module ${curriculumModule.number}: ${curriculumModule.title}.`
          : archived === false
            ? `Restored module ${curriculumModule.number}: ${curriculumModule.title}.`
            : `Edited module ${curriculumModule.number}: ${curriculumModule.title}.`,
    });

    if (archived === undefined) {
      await notifyCurriculumUpdated(
        curriculumId,
        `Module ${curriculumModule.number} (${curriculumModule.title}) was edited in ${existing.curriculum.name}.`,
      );
    }

    return NextResponse.json({
      message:
        archived === true
          ? "Module archived. Its lessons and topics stay in the history."
          : archived === false
            ? "Module restored."
            : "Module updated successfully.",
      module: curriculumModule,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That module number is already used in this curriculum." },
        { status: 409 },
      );
    }
    console.error("Curriculum module update error:", error);
    return NextResponse.json(
      { message: "Unable to update the module." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  {
    params,
  }: { params: Promise<{ curriculumId: string; moduleId: string }> },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { curriculumId, moduleId } = await params;
  try {
    const existing = await prisma.curriculumModule.findFirst({
      where: {
        id: moduleId,
        curriculumId,
        curriculum: await activeHubFilter(authorization.session),
      },
      select: { id: true, number: true, title: true },
    });
    if (!existing) {
      return NextResponse.json(
        { message: "Module not found." },
        { status: 404 },
      );
    }

    const dependencies = await moduleDependencies(moduleId);
    if (dependencies.hasDependencies) {
      return NextResponse.json(
        {
          message: `This module is still referenced by ${dependencies.blockers.join(", ")}. Archive it instead of deleting it so the academic record stays intact.`,
          blockers: dependencies.blockers,
          counts: dependencies.counts,
        },
        { status: 409 },
      );
    }

    await prisma.curriculumModule.delete({ where: { id: moduleId } });

    await recordAudit(authorization.session.user, {
      action: "MODULE_DELETED",
      entityType: "CurriculumModule",
      entityId: existing.id,
      summary: `Deleted unused module ${existing.number}: ${existing.title}.`,
    });

    await notifyCurriculumUpdated(
      curriculumId,
      `Module ${existing.number} (${existing.title}) was removed.`,
    );

    return NextResponse.json({ message: "Module deleted successfully." });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Module not found." },
        { status: 404 },
      );
    }
    console.error("Curriculum module deletion error:", error);
    return NextResponse.json(
      { message: "Unable to delete the module." },
      { status: 500 },
    );
  }
}
