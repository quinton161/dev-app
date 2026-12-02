import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { Prisma } from "@/src/generated/prisma/client";
import { CohortStatus, UserRole } from "@/src/generated/prisma/enums";
import { prisma } from "@/src/lib/prisma";
import {
  canManageCohorts,
  visibleCohortWhere,
} from "@/src/lib/cohort-access";
import { activeHubId } from "@/src/lib/hub-access";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const cohortSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    code: z
      .string()
      .trim()
      .min(3)
      .max(30)
      .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.")
      .transform((value) => value.toUpperCase()),
    startDate: z.string().regex(datePattern).refine(isValidDate),
    endDate: z
      .union([z.string().regex(datePattern).refine(isValidDate), z.literal("")])
      .transform((value) => (value ? value : null)),
    status: z.enum(CohortStatus),
    instructorId: z.string().trim().max(191).transform((value) => value || null),
  })
  .refine(
    ({ startDate, endDate }) => !endDate || endDate >= startDate,
    { path: ["endDate"], message: "End date must be on or after the start date." },
  );

function isValidDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET() {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  try {
    const cohorts = await prisma.cohort.findMany({
      where: await visibleCohortWhere(session),
      orderBy: [{ startDate: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        code: true,
        startDate: true,
        endDate: true,
        status: true,
        instructor: {
          select: {
            user: { select: { firstName: true, lastName: true } },
          },
        },
        _count: {
          select: { enrollments: { where: { status: "ACTIVE" } } },
        },
      },
    });

    return NextResponse.json(
      cohorts.map(({ _count, ...cohort }) => ({
        ...cohort,
        activeEnrollmentCount: _count.enrollments,
      })),
    );
  } catch (error) {
    console.error("Cohort list error:", error);
    return NextResponse.json(
      { message: "Unable to load cohorts." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await auth();

  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (!canManageCohorts(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to create cohorts." },
      { status: 403 },
    );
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

  const validation = cohortSchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the cohort information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { name, code, startDate, endDate, status, instructorId } =
    validation.data;

  try {
    const hubId = await activeHubId(session);
    if (!hubId) {
      return NextResponse.json(
        { message: "Choose a hub before creating a cohort." },
        { status: 400 },
      );
    }

    if (instructorId) {
      const instructor = await prisma.instructor.findFirst({
        where: {
          id: instructorId,
          user: { isActive: true, role: UserRole.INSTRUCTOR, hubId },
        },
        select: { id: true },
      });

      if (!instructor) {
        return NextResponse.json(
          { message: "Choose an active instructor account." },
          { status: 400 },
        );
      }
    }

    const cohort = await prisma.cohort.create({
      data: {
        hubId,
        name,
        code,
        startDate: new Date(`${startDate}T00:00:00.000Z`),
        endDate: endDate ? new Date(`${endDate}T00:00:00.000Z`) : null,
        status,
        instructorId,
      },
      select: { id: true, name: true, code: true },
    });

    return NextResponse.json(
      { message: "Cohort created successfully.", cohort },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { message: "That cohort code is already in use." },
        { status: 409 },
      );
    }

    console.error("Cohort creation error:", error);
    return NextResponse.json(
      { message: "Unable to create cohort." },
      { status: 500 },
    );
  }
}
