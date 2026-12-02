import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { CurriculumType } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubFilter } from "@/src/lib/hub-access";

const moduleSchema = z.object({
  number: z.number().int().min(1).max(100),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).transform((value) => value || null),
  learningOutcomes: z.array(z.string().trim().min(1).max(500)).max(20),
});

export async function POST(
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

  const validation = moduleSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the module information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { curriculumId } = await params;
  try {
    const curriculum = await prisma.curriculum.findFirst({
      where: { id: curriculumId, ...(await activeHubFilter(authorization.session)) },
      select: { id: true, type: true, isActive: true },
    });
    if (!curriculum || !curriculum.isActive) {
      return NextResponse.json(
        { message: "Active curriculum not found." },
        { status: 404 },
      );
    }

    const minimumNumber =
      curriculum.type === CurriculumType.CRASH_COURSE ? 1 : 4;
    const maximumNumber =
      curriculum.type === CurriculumType.CRASH_COURSE ? 3 : 100;
    if (
      validation.data.number < minimumNumber ||
      validation.data.number > maximumNumber
    ) {
      return NextResponse.json(
        {
          message:
            curriculum.type === CurriculumType.CRASH_COURSE
              ? "Crash Course modules must be numbered 1 to 3."
              : "Specialisation modules must be numbered 4 or higher.",
        },
        { status: 400 },
      );
    }

    const curriculumModule = await prisma.curriculumModule.create({
      data: { ...validation.data, curriculumId },
      select: { id: true, number: true, title: true },
    });
    return NextResponse.json(
      { message: "Module added successfully.", module: curriculumModule },
      { status: 201 },
    );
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
    console.error("Curriculum module creation error:", error);
    return NextResponse.json(
      { message: "Unable to add the module." },
      { status: 500 },
    );
  }
}
