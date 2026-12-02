import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { UserRole } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { recordAudit } from "@/src/lib/audit-log";
import { activeHubFilter } from "@/src/lib/hub-access";

const managerRoles: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

const updateSchema = z
  .object({
    firstName: z.string().trim().min(2).max(50).optional(),
    lastName: z.string().trim().min(2).max(50).optional(),
    email: z
      .string()
      .trim()
      .max(254)
      .email()
      .transform((value) => value.toLowerCase())
      .optional(),
    phone: z.string().trim().max(30).optional(),
    role: z
      .enum(["ADMIN", "ACADEMIC_COORDINATOR", "INSTRUCTOR", "STUDENT"])
      .optional(),
    isActive: z.boolean().optional(),
    deactivationReason: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

async function authorisedActor() {
  const session = await auth();

  if (!session?.user) {
    return {
      error: NextResponse.json({ message: "Please sign in." }, { status: 401 }),
    } as const;
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return { error: passwordChangeResponse } as const;
  }

  if (!managerRoles.includes(session.user.role as UserRole)) {
    return {
      error: NextResponse.json(
        { message: "Only administrators can manage user accounts." },
        { status: 403 },
      ),
    } as const;
  }

  return { session } as const;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const actor = await authorisedActor();
  if ("error" in actor) {
    return actor.error;
  }

  const { userId } = await params;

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
        message: "Please check the account details.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const target = await prisma.user.findFirst({
      where: { id: userId, ...(await activeHubFilter(actor.session)) },
      select: {
        id: true,
        role: true,
        email: true,
        isActive: true,
        deletedAt: true,
      },
    });

    if (!target) {
      return NextResponse.json(
        { message: "User account not found." },
        { status: 404 },
      );
    }

    const actorIsSuperAdmin = actor.session.user.role === UserRole.SUPER_ADMIN;
    const managesAdmins =
      target.role === UserRole.ADMIN || target.role === UserRole.SUPER_ADMIN;

    if (managesAdmins && !actorIsSuperAdmin) {
      return NextResponse.json(
        {
          message:
            "Only a Super Admin can manage administrator-level accounts.",
        },
        { status: 403 },
      );
    }

    if (target.id === actor.session.user.id && validation.data.role) {
      return NextResponse.json(
        { message: "You cannot change your own role." },
        { status: 400 },
      );
    }

    if (
      validation.data.role === "ADMIN" &&
      !actorIsSuperAdmin
    ) {
      return NextResponse.json(
        { message: "Only a Super Admin can grant administrator access." },
        { status: 403 },
      );
    }

    const { role, isActive, deactivationReason, ...profile } = validation.data;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...profile,
        ...(role ? { role: role as UserRole } : {}),
        ...(isActive !== undefined
          ? {
              isActive,
              deactivationReason: isActive
                ? null
                : deactivationReason ?? "Deactivated by an administrator",
            }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        isActive: true,
      },
    });

    const changes = Object.keys(validation.data).join(", ");
    await recordAudit(actor.session.user, {
      action:
        isActive === false
          ? "USER_DEACTIVATED"
          : isActive === true
            ? "USER_REACTIVATED"
            : "USER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      summary: `Updated ${updated.email} (${changes}).`,
      metadata: { fields: changes },
    });

    return NextResponse.json({
      message:
        isActive === false
          ? "Account deactivated. Academic history is kept."
          : isActive === true
            ? "Account reactivated."
            : "Account updated.",
      user: updated,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That email address is already in use." },
        { status: 409 },
      );
    }

    console.error("User update error:", error);
    return NextResponse.json(
      { message: "Unable to update the account." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const actor = await authorisedActor();
  if ("error" in actor) {
    return actor.error;
  }

  const { userId } = await params;
  const permanent = new URL(request.url).searchParams.get("permanent") === "true";

  try {
    const target = await prisma.user.findFirst({
      where: { id: userId, ...(await activeHubFilter(actor.session)) },
      select: {
        id: true,
        role: true,
        email: true,
        deletedAt: true,
        student: {
          select: {
            id: true,
            _count: {
              select: {
                submissions: true,
                attendance: true,
                achievements: true,
                projectAssessments: true,
                enrollments: true,
              },
            },
          },
        },
        instructor: {
          select: { id: true, _count: { select: { cohorts: true } } },
        },
      },
    });

    if (!target) {
      return NextResponse.json(
        { message: "User account not found." },
        { status: 404 },
      );
    }

    if (target.id === actor.session.user.id) {
      return NextResponse.json(
        { message: "You cannot delete your own account." },
        { status: 400 },
      );
    }

    if (
      target.role === UserRole.SUPER_ADMIN ||
      (target.role === UserRole.ADMIN &&
        actor.session.user.role !== UserRole.SUPER_ADMIN)
    ) {
      return NextResponse.json(
        {
          message:
            "Only a Super Admin can delete administrator-level accounts.",
        },
        { status: 403 },
      );
    }

    if (target.deletedAt) {
      return NextResponse.json(
        { message: "That account has already been archived." },
        { status: 409 },
      );
    }

    if (!permanent) {
      await prisma.user.update({
        where: { id: target.id },
        data: {
          deletedAt: new Date(),
          isActive: false,
          deactivationReason: "Account archived by an administrator",
        },
      });

      await recordAudit(actor.session.user, {
        action: "USER_ARCHIVED",
        entityType: "User",
        entityId: target.id,
        summary: `Archived ${target.email}. Academic history retained.`,
      });

      return NextResponse.json({
        message:
          "Account archived. Sign-in is disabled and all academic history is retained.",
      });
    }

    // Permanent deletion is refused while academic records still point at the
    // account, so a graduated student never loses their history by accident.
    const blockers: string[] = [];
    const counts = target.student?._count;

    if (counts) {
      if (counts.submissions > 0) blockers.push(`${counts.submissions} submissions`);
      if (counts.attendance > 0)
        blockers.push(`${counts.attendance} attendance records`);
      if (counts.achievements > 0)
        blockers.push(`${counts.achievements} achievements`);
      if (counts.projectAssessments > 0)
        blockers.push(`${counts.projectAssessments} project assessments`);
      if (counts.enrollments > 0)
        blockers.push(`${counts.enrollments} cohort enrollments`);
    }

    if (target.instructor && target.instructor._count.cohorts > 0) {
      blockers.push(`${target.instructor._count.cohorts} assigned cohorts`);
    }

    if (blockers.length > 0) {
      return NextResponse.json(
        {
          message: `Permanent deletion is blocked because the account still owns ${blockers.join(", ")}. Archive the account instead, or reassign those records first.`,
          blockers,
        },
        { status: 409 },
      );
    }

    await prisma.user.delete({ where: { id: target.id } });

    await recordAudit(actor.session.user, {
      action: "USER_DELETED",
      entityType: "User",
      entityId: target.id,
      summary: `Permanently deleted ${target.email}. No academic records were attached.`,
    });

    return NextResponse.json({ message: "Account permanently deleted." });
  } catch (error) {
    console.error("User deletion error:", error);
    return NextResponse.json(
      { message: "Unable to delete the account." },
      { status: 500 },
    );
  }
}
