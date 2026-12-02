import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { CurriculumType } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubId, activeHubFilter } from "@/src/lib/hub-access";

const curriculumSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers, and hyphens.")
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(100),
  type: z.enum(CurriculumType),
  description: z.string().trim().max(1000).transform((value) => value || null),
});

export async function POST(request: Request) {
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

  const validation = curriculumSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the curriculum information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const hubId = await activeHubId(authorization.session);
    if (!hubId) {
      return NextResponse.json(
        { message: "Choose a hub before creating a curriculum." },
        { status: 400 },
      );
    }

    if (validation.data.type === CurriculumType.CRASH_COURSE) {
      const existingCore = await prisma.curriculum.findFirst({
        where: {
          type: CurriculumType.CRASH_COURSE,
          ...(await activeHubFilter(authorization.session)),
        },
        select: { id: true },
      });
      if (existingCore) {
        return NextResponse.json(
          { message: "The shared Crash Course curriculum already exists." },
          { status: 409 },
        );
      }
    }

    const curriculum = await prisma.curriculum.create({
      data: { ...validation.data, hubId },
      select: { id: true, code: true, name: true, type: true },
    });

    return NextResponse.json(
      { message: "Curriculum created successfully.", curriculum },
      { status: 201 },
    );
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
    console.error("Curriculum creation error:", error);
    return NextResponse.json(
      { message: "Unable to create the curriculum." },
      { status: 500 },
    );
  }
}
