import { NextResponse } from "next/server";
import { Prisma } from "@/src/generated/prisma/client";
import { CurriculumType } from "@/src/generated/prisma/enums";
import { z } from "zod";
import { prisma } from "@/src/lib/prisma";
import { requireCurriculumManager } from "@/src/lib/curriculum-access";
import { activeHubFilter } from "@/src/lib/hub-access";

const assignmentSchema = z.object({
  specialisationId: z.string().trim().max(191).nullable(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ studentId: string }> },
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

  const validation = assignmentSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Choose a valid specialisation." },
      { status: 400 },
    );
  }

  const { studentId } = await params;
  const { specialisationId } = validation.data;

  try {
    const hubFilter = await activeHubFilter(authorization.session);
    const student = await prisma.student.findFirst({
      where: { id: studentId, user: hubFilter },
      select: { id: true, user: { select: { hubId: true } } },
    });
    if (!student) {
      return NextResponse.json(
        { message: "Student not found." },
        { status: 404 },
      );
    }

    if (specialisationId) {
      const specialisation = await prisma.curriculum.findFirst({
        where: {
          id: specialisationId,
          type: CurriculumType.SPECIALISATION,
          isActive: true,
          hubId: student.user.hubId,
        },
        select: { id: true },
      });
      if (!specialisation) {
        return NextResponse.json(
          { message: "Choose an active specialisation." },
          { status: 400 },
        );
      }
    }

    const updatedStudent = await prisma.student.update({
      where: { id: student.id },
      data: { specialisationId },
      select: {
        id: true,
        studentCode: true,
        specialisation: { select: { id: true, name: true, code: true } },
      },
    });

    return NextResponse.json({
      message: specialisationId
        ? "Student specialisation assigned."
        : "Student specialisation cleared.",
      student: updatedStudent,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { message: "Student not found." },
        { status: 404 },
      );
    }
    console.error("Student specialisation assignment error:", error);
    return NextResponse.json(
      { message: "Unable to update the student's specialisation." },
      { status: 500 },
    );
  }
}
