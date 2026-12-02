import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "../../../../auth";
import { prisma } from "@/src/lib/prisma";
import { UserRole } from "@/src/generated/prisma/enums";
import { rejectPendingPasswordChange } from "@/src/lib/password-policy";
import {
  ProjectReviewError,
  analyzeProjectAssessment,
  parseGithubRepoUrl,
} from "@/src/lib/project-review";
import { notifyProjectSubmitted } from "@/src/lib/notifications";

const schema = z.object({
  repoUrl: z.string().trim().url().max(500),
  scope: z
    .string()
    .trim()
    .min(20, "Describe what your project does in at least 20 characters.")
    .max(4_000),
  requirements: z
    .array(z.string().trim().min(3).max(300))
    .max(15)
    .optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: "Please sign in." }, { status: 401 });
  }

  const passwordChangeResponse = rejectPendingPasswordChange(session);
  if (passwordChangeResponse) {
    return passwordChangeResponse;
  }

  if (session.user.role !== UserRole.STUDENT) {
    return NextResponse.json(
      { message: "Only students can submit a project for review." },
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

  const validation = schema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      {
        message:
          "Add your repository link and describe your project scope before submitting.",
        errors: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { repoUrl, scope } = validation.data;
  const requirements = (validation.data.requirements ?? [])
    .map((entry) => entry.replace(/^[-*\d.\s]+/, "").trim())
    .filter(Boolean);

  const repo = parseGithubRepoUrl(repoUrl);
  if (!repo) {
    return NextResponse.json(
      {
        message:
          "Enter a public GitHub repository URL, for example https://github.com/you/project.",
      },
      { status: 400 },
    );
  }

  try {
    const student = await prisma.student.findUnique({
      where: { userId: session.user.id },
      select: {
        id: true,
        enrollments: {
          where: {
            status: "ACTIVE",
            cohort: { hubId: session.user.hubId },
          },
          orderBy: { enrolledAt: "desc" },
          take: 1,
          select: { cohortId: true },
        },
      },
    });

    if (!student) {
      return NextResponse.json(
        { message: "Your student profile is not linked yet." },
        { status: 404 },
      );
    }

    const openSubmission = await prisma.projectAssessment.findFirst({
      where: {
        studentId: student.id,
        repoUrl,
        status: { in: ["PENDING", "ANALYSED"] },
      },
      select: { id: true },
    });

    // Resubmitting a repository while it still awaits review replaces the
    // scope and re-runs the review, so a submission made without a scope can
    // always be fixed instead of being stuck forever.
    const project = openSubmission
      ? await prisma.projectAssessment.update({
          where: { id: openSubmission.id },
          data: {
            cohortId: student.enrollments[0]?.cohortId ?? null,
            scope,
            scopeRequirements: requirements,
            status: "PENDING",
            analysisError: null,
          },
          select: { id: true, status: true, createdAt: true },
        })
      : await prisma.projectAssessment.create({
          data: {
            studentId: student.id,
            cohortId: student.enrollments[0]?.cohortId ?? null,
            repoUrl,
            scope,
            scopeRequirements: requirements,
            status: "PENDING",
          },
          select: { id: true, status: true, createdAt: true },
        });

    await notifyProjectSubmitted(project.id);

    try {
      const review = await analyzeProjectAssessment(project.id);

      return NextResponse.json(
        {
          message: `Project received. The AI reviewer read ${
            review.filesReviewed.length
          } file${review.filesReviewed.length === 1 ? "" : "s"} from ${
            repo.owner
          }/${repo.repo} and checked them against your scope. Your instructor will confirm the result.`,
          project: { ...project, status: "ANALYSED" },
          review,
        },
        { status: 201 },
      );
    } catch (error) {
      const failure =
        error instanceof ProjectReviewError
          ? error
          : new ProjectReviewError(
              "The project was saved, but the AI review could not run.",
              502,
            );

      return NextResponse.json(
        {
          message: `Project submitted, but the AI review could not run: ${failure.message} Your instructor can retry it.`,
          project: { ...project, status: "PENDING" },
          analysisError: failure.message,
        },
        { status: 201 },
      );
    }
  } catch (error) {
    console.error("Student project submission error:", error);
    return NextResponse.json(
      { message: "Unable to submit the project." },
      { status: 500 },
    );
  }
}
