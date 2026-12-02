import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubFilter } from "@/src/lib/hub-access";

const topicSchema = z.object({
  number: z.number().int().min(1).max(100),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(2000).transform((value) => value || null),
  learningOutcomes: z.array(z.string().trim().min(1).max(500)).max(20),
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const validation = topicSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message: "Please check the topic information.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { curriculumId, moduleId } = await params;
  try {
    const parentModule = await prisma.curriculumModule.findFirst({
      where: {
        id: moduleId,
        curriculumId,
        curriculum: {
          isActive: true,
          ...(await activeHubFilter(authorization.session)),
        },
      },
      select: { id: true },
    });
    if (!parentModule) {
      return NextResponse.json(
        { message: "Module not found in an active curriculum." },
        { status: 404 },
      );
    }

    const topic = await prisma.curriculumTopic.create({
      data: { ...validation.data, moduleId },
      select: { id: true, number: true, title: true },
    });
    return NextResponse.json(
      { message: "Topic added successfully.", topic },
      { status: 201 },
    );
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
    console.error("Curriculum topic creation error:", error);
    return NextResponse.json(
      { message: "Unable to add the topic." },
      { status: 500 },
    );
  }
}
