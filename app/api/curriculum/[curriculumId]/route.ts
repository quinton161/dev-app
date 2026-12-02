import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { CurriculumType } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { curriculumDependencies } from "@/src/lib/curriculum-dependencies";
import { recordAudit } from "@/src/lib/audit-log";
import { notifyCurriculumUpdated } from "@/src/lib/notifications";
import { activeHubFilter } from "@/src/lib/hub-access";

const updateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(30)
      .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.")
      .transform((value) => value.toUpperCase())
      .optional(),
    name: z.string().trim().min(2).max(100).optional(),
    description: z
      .string()
      .trim()
      .max(1000)
      .transform((value) => value || null)
      .optional(),
    isActive: z.boolean().optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ curriculumId: string }> },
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
        message: "Please check the curriculum information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { curriculumId } = await params;
  try {
    const hubFilter = await activeHubFilter(authorization.session);
    const existing = await prisma.curriculum.findFirst({
      where: { id: curriculumId, ...hubFilter },
      select: { id: true, type: true },
    });
    if (!existing) {
      return NextResponse.json(
        { message: "Curriculum not found." },
        { status: 404 },
      );
    }

    if (
      validation.data.isActive === false &&
      existing.type === CurriculumType.CRASH_COURSE
    ) {
      return NextResponse.json(
        { message: "The shared Crash Course cannot be deactivated." },
        { status: 400 },
      );
    }

    if (validation.data.isActive === false) {
      const assignedStudents = await prisma.student.count({
        where: { specialisationId: curriculumId },
      });
      if (assignedStudents > 0) {
        return NextResponse.json(
          {
            message:
              "Reassign students before deactivating this specialisation.",
          },
          { status: 409 },
        );
      }
    }

    const { archived, ...rest } = validation.data;
    const curriculum = await prisma.curriculum.update({
      where: { id: curriculumId },
      data: {
        ...rest,
        ...(archived !== undefined
          ? {
              archivedAt: archived ? new Date() : null,
              ...(archived ? { isActive: false } : {}),
            }
          : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        type: true,
        isActive: true,
        archivedAt: true,
      },
    });

    await recordAudit(authorization.session.user, {
      action:
        archived === true
          ? "CURRICULUM_ARCHIVED"
          : archived === false
            ? "CURRICULUM_RESTORED"
            : "CURRICULUM_UPDATED",
      entityType: "Curriculum",
      entityId: curriculum.id,
      summary:
        archived === true
          ? `Archived curriculum ${curriculum.name}.`
          : archived === false
            ? `Restored curriculum ${curriculum.name}.`
            : `Updated curriculum ${curriculum.name} (${Object.keys(rest).join(", ")}).`,
    });

    await notifyCurriculumUpdated(
      curriculum.id,
      archived === true
        ? `${curriculum.name} was archived.`
        : archived === false
          ? `${curriculum.name} was restored.`
          : `${curriculum.name} was edited.`,
    );

    return NextResponse.json({
      message:
        archived === true
          ? "Curriculum archived. Existing lessons and marks are kept."
          : archived === false
            ? "Curriculum restored."
            : "Curriculum updated successfully.",
      curriculum,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That curriculum code is already in use." },
        { status: 409 },
      );
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Curriculum not found." },
        { status: 404 },
      );
    }
    console.error("Curriculum update error:", error);
    return NextResponse.json(
      { message: "Unable to update the curriculum." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ curriculumId: string }> },
) {
  const authorization = await requireCurriculumManager();
  if (!authorization.authorized) {
    return authorization.response;
  }

  const { curriculumId } = await params;
  try {
    const curriculum = await prisma.curriculum.findFirst({
      where: { id: curriculumId, ...(await activeHubFilter(authorization.session)) },
      select: { id: true, type: true },
    });

    if (!curriculum) {
      return NextResponse.json(
        { message: "Curriculum not found." },
        { status: 404 },
      );
    }

    if (curriculum.type === CurriculumType.CRASH_COURSE) {
      return NextResponse.json(
        { message: "The shared Crash Course cannot be deleted." },
        { status: 400 },
      );
    }

    const dependencies = await curriculumDependencies(curriculumId);
    if (dependencies.hasDependencies) {
      return NextResponse.json(
        {
          message: `This curriculum is still referenced by ${dependencies.blockers.join(", ")}. Archive it instead so existing teaching records survive.`,
          blockers: dependencies.blockers,
          counts: dependencies.counts,
        },
        { status: 409 },
      );
    }

    await prisma.curriculum.delete({ where: { id: curriculumId } });

    await recordAudit(authorization.session.user, {
      action: "CURRICULUM_DELETED",
      entityType: "Curriculum",
      entityId: curriculumId,
      summary: "Deleted an unused curriculum track.",
    });

    return NextResponse.json({ message: "Curriculum deleted successfully." });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Curriculum not found." },
        { status: 404 },
      );
    }
    console.error("Curriculum deletion error:", error);
    return NextResponse.json(
      { message: "Unable to delete the curriculum." },
      { status: 500 },
    );
  }
}
