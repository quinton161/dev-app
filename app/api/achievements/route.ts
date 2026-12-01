import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../auth";
import { db } from "@/src/lib/prisma";
import { UserRole } from "@/src/lib/enums";
import { and } from "@prisma/orm-postgres/orm-client";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import { isAcademicStaff } from "@/src/lib/instructor-access";

const achievementSchema = z.object({
  studentId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(1000).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const url = new URL(request.url);
  const studentId = url.searchParams.get("studentId");

  try {
    const achievements = await db.orm.public.Achievement
      .where((achievement) =>
        and(
          session.user.role === UserRole.STUDENT
            ? achievement.student.some((student) =>
                student.userId.eq(session.user!.id),
              )
            : session.user.role === UserRole.INSTRUCTOR
              ? achievement.student.some((student) =>
                  student.enrollments.some((enrollment) =>
                    enrollment.cohort!.some((cohort) =>
                      cohort.instructor!.some((instructor) =>
                        instructor.userId.eq(session.user!.id),
                      ),
                    ),
                  ),
                )
              : achievement.id.isNotNull(),
          ...(studentId ? [achievement.studentId.eq(studentId)] : []),
        ),
      )
      .orderBy((achievement) => achievement.awardedAt.desc())
      .include("student", (student) =>
        student
          .select("id", "studentCode")
          .include("user", (user) => user.select("firstName", "lastName")),
      )
      .include("awardedBy", (awardedBy) =>
        awardedBy.select("firstName", "lastName"),
      )
      .all();

    return NextResponse.json(achievements);
  } catch (error) {
    console.error("Achievement list error:", error);
    return NextResponse.json(
      { message: "Unable to load achievements." },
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

  if (!isAcademicStaff(session.user.role)) {
    return NextResponse.json(
      { message: "You are not allowed to record achievements." },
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

  const validation = achievementSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { message: "Please check the achievement details." },
      { status: 400 },
    );
  }

  const { studentId, title, description } = validation.data;

  try {
    const student = await db.orm.public.Student
      .select("id")
      .first({ id: studentId });
    if (!student) {
      return NextResponse.json(
        { message: "Student not found." },
        { status: 404 },
      );
    }

    if (session.user.role === UserRole.INSTRUCTOR) {
      const teaches = await db.orm.public.Enrollment
        .select("id")
        .where((enrollment) =>
          and(
            enrollment.studentId.eq(studentId),
            enrollment.cohort!.some((cohort) =>
              cohort.instructor!.some((instructor) =>
                instructor.userId.eq(session.user!.id),
              ),
            ),
          ),
        )
        .first();
      if (!teaches) {
        return NextResponse.json(
          { message: "This student is not in one of your cohorts." },
          { status: 403 },
        );
      }
    }

    const achievement = await db.orm.public.Achievement
      .select("id", "title", "awardedAt")
      .create({
        studentId,
        title,
        description: description ?? null,
        awardedById: session.user.id,
      });

    return NextResponse.json(
      { message: "Achievement recorded.", achievement },
      { status: 201 },
    );
  } catch (error) {
    console.error("Achievement creation error:", error);
    return NextResponse.json(
      { message: "Unable to record the achievement." },
      { status: 500 },
    );
  }
}
